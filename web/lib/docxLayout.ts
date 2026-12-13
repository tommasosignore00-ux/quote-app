import { DOMParser } from '@xmldom/xmldom';
import JSZip from 'jszip';

/**
 * Copies the look of a Word quote (tables, column widths, borders, colours, fonts, letterhead)
 * into a tree that can be printed as HTML. The AI never redraws the page: it only says which
 * text becomes which field, so the template keeps the look of the uploaded file.
 */

type XmlElement = Element;
type Css = Record<string, string>;

export type TextNode = { kind: 'text'; id: string; text: string; css: Css };
export type ElementNode = {
  kind: 'el';
  tag: 'div' | 'p' | 'table' | 'tr' | 'td' | 'br';
  css: Css;
  id?: string;
  attrs?: Record<string, string>;
  children: LayoutNode[];
};
export type ImageNode = { kind: 'img'; src: string; css: Css };
export type RawNode = { kind: 'raw'; html: string };
export type LayoutNode = TextNode | ElementNode | ImageNode | RawNode;
export type DocxLayout = { page: Css; nodes: LayoutNode[] };

const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
};
const MAX_IMAGE_CHARS = 700_000;

/* ---------- small XML helpers (names without the "w:" prefix) ---------- */

const local = (el: { nodeName: string }) => el.nodeName.replace(/^.*:/, '');

function kids(el: XmlElement | undefined, name?: string): XmlElement[] {
  const out: XmlElement[] = [];
  for (let node = el?.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 1 && (!name || local(node) === name)) {
      out.push(node as XmlElement);
    }
  }
  return out;
}
const kid = (el: XmlElement | undefined, ...path: string[]): XmlElement | undefined =>
  path.reduce<XmlElement | undefined>((at, name) => kids(at, name)[0], el);

function attr(el: XmlElement | undefined, name: string): string {
  for (let i = 0; el && i < el.attributes.length; i++) {
    const item = el.attributes.item(i);
    if (item && local(item) === name) return item.value;
  }
  return '';
}
const num = (el: XmlElement | undefined, name: string): number | undefined => {
  const raw = attr(el, name);
  const value = Number(raw);
  return raw && Number.isFinite(value) ? value : undefined;
};
function descendants(el: XmlElement, name: string, out: XmlElement[] = []): XmlElement[] {
  for (const child of kids(el)) {
    if (local(child) === name) out.push(child);
    descendants(child, name, out);
  }
  return out;
}

const isOn = (el: XmlElement) => !/^(0|false|off|none)$/i.test(attr(el, 'val'));
const hex = (value: string) =>
  /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : '';
const round = (value: number) => String(Math.round(value * 10) / 10);
const twips = (value: number) => `${round(value / 20)}pt`;

/* ---------- formatting ---------- */

const HIGHLIGHTS: Record<string, string> = {
  yellow: '#ffff00',
  green: '#00ff00',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  lightGray: '#c0c0c0',
  darkGray: '#808080',
};

function shading(el: XmlElement | undefined): string {
  return el ? hex(attr(el, 'fill')) : '';
}

function border(el: XmlElement | undefined): string | undefined {
  if (!el) return undefined;
  const kind = attr(el, 'val');
  if (!kind || kind === 'nil' || kind === 'none') return 'none';
  const width = Math.max(1, Math.round(((num(el, 'sz') ?? 4) / 8) * 1.333));
  const style =
    kind === 'double'
      ? 'double'
      : /dash/i.test(kind)
        ? 'dashed'
        : kind === 'dotted'
          ? 'dotted'
          : 'solid';
  return `${style === 'double' ? Math.max(3, width) : width}px ${style} ${hex(attr(el, 'color')) || '#000000'}`;
}

type Side = 'top' | 'right' | 'bottom' | 'left';
const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
/** Newer files call left and right "start" and "end". */
const sideOf = (el: XmlElement | undefined, side: Side) =>
  kid(el, side) ||
  (side === 'left' ? kid(el, 'start') : side === 'right' ? kid(el, 'end') : undefined);

class Reader {
  private textCount = 0;
  private blockCount = 0;
  private imageChars = 0;
  private styles = new Map<string, XmlElement>();
  private defaultParagraph = '';
  private defaultRun: Css = {};
  private defaultBlock: Css = {};
  private themeFonts: Record<string, string> = {};
  private bullets = new Map<string, string>();
  private counters = new Map<string, number>();
  private rels = new Map<string, string>();

  constructor(private zip: JSZip) {}

  private async xml(path: string): Promise<XmlElement | undefined> {
    const text = await this.zip.file(path)?.async('string');
    if (!text) return undefined;
    const doc = new DOMParser({
      errorHandler: { warning: () => undefined, error: () => undefined },
    }).parseFromString(text, 'text/xml');
    return (doc?.documentElement as XmlElement | null) || undefined;
  }

  private async loadRels(part: string) {
    const root = await this.xml(part.replace('word/', 'word/_rels/') + '.rels');
    this.rels = new Map();
    for (const rel of kids(root)) {
      const target = attr(rel, 'Target').replace(/^\/?(word\/)?/, '');
      if (attr(rel, 'TargetMode') === 'External') continue;
      const file = this.zip.file(`word/${target}`);
      const mime = IMAGE_MIME[target.split('.').pop()?.toLowerCase() || ''];
      if (file && mime) {
        this.rels.set(
          attr(rel, 'Id'),
          `data:${mime};base64,${await file.async('base64')}`
        );
      } else if (/^(header|footer)\d*\.xml$/.test(target)) {
        this.rels.set(attr(rel, 'Id'), `word/${target}`);
      }
    }
  }

  private async loadStyles() {
    const theme = await this.xml('word/theme/theme1.xml');
    const fonts = theme ? descendants(theme, 'fontScheme')[0] : undefined;
    this.themeFonts = {
      minor: attr(kid(fonts, 'minorFont', 'latin'), 'typeface'),
      major: attr(kid(fonts, 'majorFont', 'latin'), 'typeface'),
    };
    const root = await this.xml('word/styles.xml');
    for (const style of kids(root, 'style')) {
      const id = attr(style, 'styleId');
      this.styles.set(id, style);
      if (attr(style, 'type') === 'paragraph' && attr(style, 'default') === '1') {
        this.defaultParagraph = id;
      }
    }
    const defaults = kid(root, 'docDefaults');
    this.defaultRun = {
      'font-size': '10pt',
      ...this.runCss(kid(defaults, 'rPrDefault', 'rPr')),
    };
    this.defaultBlock = this.blockCss(kid(defaults, 'pPrDefault', 'pPr'));

    const numbering = await this.xml('word/numbering.xml');
    const abstract = new Map(
      kids(numbering, 'abstractNum').map((el) => [attr(el, 'abstractNumId'), el])
    );
    for (const item of kids(numbering, 'num')) {
      const levels = kids(abstract.get(attr(kid(item, 'abstractNumId'), 'val')), 'lvl');
      for (const level of levels) {
        const bullet = attr(kid(level, 'numFmt'), 'val') === 'bullet';
        this.bullets.set(
          `${attr(item, 'numId')}/${attr(level, 'ilvl')}`,
          bullet ? '•' : attr(kid(level, 'lvlText'), 'val') || '%1.'
        );
      }
    }
  }

  /** Style chain from the base style down to the given one. */
  private chain(id: string): XmlElement[] {
    const out: XmlElement[] = [];
    let at = this.styles.get(id);
    while (at && !out.includes(at)) {
      out.unshift(at);
      at = this.styles.get(attr(kid(at, 'basedOn'), 'val'));
    }
    return out;
  }

  private runCss(rPr: XmlElement | undefined): Css {
    const css: Css = {};
    for (const el of kids(rPr)) {
      const value = attr(el, 'val');
      switch (local(el)) {
        case 'b':
          css['font-weight'] = isOn(el) ? 'bold' : 'normal';
          break;
        case 'i':
          css['font-style'] = isOn(el) ? 'italic' : 'normal';
          break;
        case 'u':
          css['text-decoration'] = isOn(el) ? 'underline' : 'none';
          break;
        case 'strike':
          if (isOn(el)) css['text-decoration'] = 'line-through';
          break;
        case 'caps':
          css['text-transform'] = isOn(el) ? 'uppercase' : 'none';
          break;
        case 'smallCaps':
          css['font-variant'] = isOn(el) ? 'small-caps' : 'normal';
          break;
        case 'vertAlign':
          if (value === 'superscript') css['vertical-align'] = 'super';
          if (value === 'subscript') css['vertical-align'] = 'sub';
          break;
        case 'color':
          if (hex(value)) css.color = hex(value);
          break;
        case 'sz':
          if (num(el, 'val')) css['font-size'] = `${round(num(el, 'val')! / 2)}pt`;
          break;
        case 'highlight':
          if (HIGHLIGHTS[value]) css['background-color'] = HIGHLIGHTS[value];
          break;
        case 'shd':
          if (shading(el)) css['background-color'] = shading(el);
          break;
        case 'rFonts': {
          const theme = attr(el, 'asciiTheme');
          const font =
            attr(el, 'ascii') ||
            (theme ? this.themeFonts[theme.startsWith('major') ? 'major' : 'minor'] : '');
          // Only names: the value ends up inside a style.
          if (font && /^[\w .-]+$/.test(font)) {
            css['font-family'] = `'${font}', Arial, sans-serif`;
          }
          break;
        }
      }
    }
    return css;
  }

  private blockCss(pPr: XmlElement | undefined): Css {
    const css: Css = {};
    for (const el of kids(pPr)) {
      switch (local(el)) {
        case 'jc': {
          const value = attr(el, 'val');
          css['text-align'] =
            value === 'center'
              ? 'center'
              : value === 'right' || value === 'end'
                ? 'right'
                : value === 'both'
                  ? 'justify'
                  : 'left';
          break;
        }
        case 'spacing': {
          const before = num(el, 'before');
          const after = num(el, 'after');
          const line = num(el, 'line');
          if (before !== undefined) css['margin-top'] = twips(before);
          if (after !== undefined) css['margin-bottom'] = twips(after);
          if (line) {
            // "auto" counts in 240ths of a line, and a Word line is about 1.15 times the font.
            css['line-height'] = /^(exact|atLeast)$/.test(attr(el, 'lineRule'))
              ? twips(line)
              : String(Math.round((line / 240) * 115) / 100);
          }
          break;
        }
        case 'ind': {
          const left = num(el, 'left') ?? num(el, 'start');
          const right = num(el, 'right') ?? num(el, 'end');
          const first = num(el, 'firstLine');
          const hanging = num(el, 'hanging');
          if (left !== undefined) css['margin-left'] = twips(left);
          if (right !== undefined) css['margin-right'] = twips(right);
          if (first) css['text-indent'] = twips(first);
          if (hanging) css['text-indent'] = twips(-hanging);
          break;
        }
        case 'shd':
          if (shading(el)) css['background-color'] = shading(el);
          break;
        case 'pBdr':
          for (const side of SIDES) {
            const line = border(sideOf(el, side));
            if (line) css[`border-${side}`] = line;
          }
          break;
      }
    }
    return css;
  }

  private image(el: XmlElement): LayoutNode[] {
    const blip = descendants(el, 'blip')[0] || descendants(el, 'imagedata')[0];
    const src = this.rels.get(attr(blip, 'embed') || attr(blip, 'id'));
    if (!src?.startsWith('data:') || this.imageChars + src.length > MAX_IMAGE_CHARS) {
      return [];
    }
    this.imageChars += src.length;
    const size = descendants(el, 'extent')[0];
    const width = num(size, 'cx');
    const css: Css = { 'max-width': '100%', height: 'auto' };
    if (width) css.width = `${Math.round(width / 9525)}px`;
    const align = descendants(el, 'positionH')[0];
    if (align && /right/.test(descendants(align, 'align')[0]?.textContent || '')) {
      css.float = 'right';
    }
    return [{ kind: 'img', src, css }];
  }

  private paragraph(p: XmlElement, inherited: Css): LayoutNode[] {
    const pPr = kid(p, 'pPr');
    const styles = this.chain(attr(kid(pPr, 'pStyle'), 'val') || this.defaultParagraph);
    const css: Css = {
      'margin-top': '0pt',
      'margin-bottom': '0pt',
      ...this.defaultBlock,
    };
    let runBase: Css = { ...this.defaultRun, ...inherited };
    for (const style of styles) {
      Object.assign(css, this.blockCss(kid(style, 'pPr')));
      runBase = { ...runBase, ...this.runCss(kid(style, 'rPr')) };
    }
    Object.assign(css, this.blockCss(pPr));

    const children: LayoutNode[] = [];
    /** Text boxes hold paragraphs of their own: they go after this one. */
    const boxes: LayoutNode[] = [];
    const addText = (text: string, style: Css) => {
      const last = children[children.length - 1];
      // Word splits a sentence in many runs: equal ones are joined, so a field is one piece.
      if (last?.kind === 'text' && JSON.stringify(last.css) === JSON.stringify(style)) {
        last.text += text;
      } else {
        children.push({ kind: 'text', id: `s${++this.textCount}`, text, css: style });
      }
    };

    const numPr = kid(pPr, 'numPr') || kid(styles[styles.length - 1], 'pPr', 'numPr');
    if (numPr) {
      const key = `${attr(kid(numPr, 'numId'), 'val')}/${attr(kid(numPr, 'ilvl'), 'val') || '0'}`;
      const label = this.bullets.get(key);
      if (label) {
        const count = (this.counters.get(key) || 0) + 1;
        this.counters.set(key, count);
        children.push({
          kind: 'raw',
          html: `${escapeHtml(label.replace(/%\d/g, String(count)))}&nbsp; `,
        });
      }
    }

    const walk = (parent: XmlElement) => {
      for (const el of kids(parent)) {
        switch (local(el)) {
          case 'r': {
            const rPr = kid(el, 'rPr');
            if (kid(rPr, 'vanish') && isOn(kid(rPr, 'vanish')!)) break;
            let style = { ...runBase };
            for (const named of this.chain(attr(kid(rPr, 'rStyle'), 'val'))) {
              style = { ...style, ...this.runCss(kid(named, 'rPr')) };
            }
            style = { ...style, ...this.runCss(rPr) };
            for (const part of kids(el)) {
              this.runPart(part, style, children, boxes, addText);
            }
            break;
          }
          case 'hyperlink':
          case 'ins':
          case 'smartTag':
          case 'fldSimple':
          case 'sdt':
          case 'sdtContent':
            walk(el);
            break;
        }
      }
    };
    walk(p);

    // An empty line keeps its height, and an empty box can receive a field.
    if (!children.length) {
      addText('', { ...runBase, ...this.runCss(kid(pPr, 'rPr')) });
    }
    return [
      { kind: 'el', tag: 'p', css, id: `p${++this.blockCount}`, children },
      ...boxes,
    ];
  }

  private runPart(
    part: XmlElement,
    style: Css,
    children: LayoutNode[],
    boxes: LayoutNode[],
    addText: (text: string, style: Css) => void
  ) {
    switch (local(part)) {
      case 't':
        addText(part.textContent || '', style);
        break;
      case 'tab':
        // A tab separates a label from its value: the two stay separate pieces.
        children.push({ kind: 'raw', html: '&emsp;&emsp;' });
        break;
      case 'noBreakHyphen':
        addText('-', style);
        break;
      case 'br':
      case 'cr':
        if (attr(part, 'type') !== 'page') {
          children.push({ kind: 'el', tag: 'br', css: {}, children: [] });
        }
        break;
      case 'AlternateContent':
        // "Fallback" repeats the same content for old versions of Word.
        for (const item of kids(kid(part, 'Choice'))) {
          this.runPart(item, style, children, boxes, addText);
        }
        break;
      case 'drawing':
      case 'pict':
      case 'object': {
        const box = descendants(part, 'txbxContent')[0];
        if (box) {
          boxes.push({ kind: 'el', tag: 'div', css: {}, children: this.blocks(box, {}) });
        } else children.push(...this.image(part));
        break;
      }
    }
  }

  private table(tbl: XmlElement, inherited: Css): LayoutNode {
    const tblPr = kid(tbl, 'tblPr');
    const styles = this.chain(attr(kid(tblPr, 'tblStyle'), 'val'));
    const sources = [...styles.map((style) => kid(style, 'tblPr')), tblPr];
    const lines: Partial<Record<Side | 'insideH' | 'insideV', string>> = {};
    const padding: Record<Side, string> = {
      top: '0pt',
      right: '5.4pt',
      bottom: '0pt',
      left: '5.4pt',
    };
    for (const source of sources) {
      const borders = kid(source, 'tblBorders');
      const margins = kid(source, 'tblCellMar');
      for (const side of SIDES) {
        lines[side] = border(sideOf(borders, side)) ?? lines[side];
        const space = num(sideOf(margins, side), 'w');
        if (space !== undefined) padding[side] = twips(space);
      }
      lines.insideH = border(kid(borders, 'insideH')) ?? lines.insideH;
      lines.insideV = border(kid(borders, 'insideV')) ?? lines.insideV;
    }
    let base = { ...inherited };
    for (const style of styles) base = { ...base, ...this.runCss(kid(style, 'rPr')) };
    const look = kid(tblPr, 'tblLook');
    const headStyled =
      attr(look, 'firstRow') === '1' ||
      (!attr(look, 'firstRow') && (parseInt(attr(look, 'val') || '0', 16) & 0x20) !== 0);
    const headStyles = headStyled
      ? styles.flatMap((style) =>
          kids(style, 'tblStylePr').filter((el) => attr(el, 'type') === 'firstRow')
        )
      : [];

    const grid = kids(kid(tbl, 'tblGrid'), 'gridCol').map((col) => num(col, 'w') || 0);
    const rows = this.unwrap(tbl, 'tr');
    const open = new Map<number, ElementNode>();
    const out = rows.map((tr, rowIndex): ElementNode => {
      const trPr = kid(tr, 'trPr');
      const rowCss: Css = {};
      const height = num(kid(trPr, 'trHeight'), 'val');
      if (height) rowCss.height = twips(height);
      const cells: ElementNode[] = [];
      let column = num(kid(trPr, 'gridBefore'), 'val') || 0;
      if (column) {
        cells.push({
          kind: 'el',
          tag: 'td',
          css: {},
          attrs: { colspan: String(column) },
          children: [],
        });
      }
      const items = this.unwrap(tr, 'tc');
      items.forEach((tc, cellIndex) => {
        const tcPr = kid(tc, 'tcPr');
        const span = num(kid(tcPr, 'gridSpan'), 'val') || 1;
        const merge = kid(tcPr, 'vMerge');
        const start = column;
        column += span;
        if (merge && attr(merge, 'val') !== 'restart') {
          const above = open.get(start);
          if (above) {
            above.attrs = {
              ...above.attrs,
              rowspan: String(Number(above.attrs?.rowspan || 1) + 1),
            };
            return;
          }
        }
        const css: Css = { 'vertical-align': 'top' };
        const valign = attr(kid(tcPr, 'vAlign'), 'val');
        if (valign === 'center') css['vertical-align'] = 'middle';
        if (valign === 'bottom') css['vertical-align'] = 'bottom';
        let text = base;
        if (rowIndex === 0) {
          for (const head of headStyles) {
            const fill = shading(kid(head, 'tcPr', 'shd'));
            if (fill) css['background-color'] = fill;
            text = { ...text, ...this.runCss(kid(head, 'rPr')) };
          }
        }
        const fill = shading(kid(tcPr, 'shd'));
        if (fill) css['background-color'] = fill;
        const edge: Record<Side, string | undefined> = {
          top: rowIndex === 0 ? lines.top : lines.insideH,
          bottom: rowIndex === rows.length - 1 ? lines.bottom : lines.insideH,
          left: cellIndex === 0 ? lines.left : lines.insideV,
          right: cellIndex === items.length - 1 ? lines.right : lines.insideV,
        };
        for (const side of SIDES) {
          const line = border(sideOf(kid(tcPr, 'tcBorders'), side)) ?? edge[side];
          if (line && line !== 'none') css[`border-${side}`] = line;
          const space = num(sideOf(kid(tcPr, 'tcMar'), side), 'w');
          css[`padding-${side}`] = space === undefined ? padding[side] : twips(space);
        }
        const cell: ElementNode = {
          kind: 'el',
          tag: 'td',
          css,
          attrs: span > 1 ? { colspan: String(span) } : undefined,
          children: this.blocks(tc, text),
        };
        if (merge) open.set(start, cell);
        else open.delete(start);
        cells.push(cell);
      });
      return {
        kind: 'el',
        tag: 'tr',
        css: rowCss,
        id: `r${++this.blockCount}`,
        children: cells,
      };
    });

    // Equal columns in a table that is not fixed are a default nobody chose: Word fits them
    // to the text, and so does the browser.
    const fixed = attr(kid(tblPr, 'tblLayout'), 'type') === 'fixed';
    const chosen = fixed || new Set(grid).size > 1 || grid.length === 1;
    const total = chosen ? grid.reduce((sum, width) => sum + width, 0) : 0;
    const css: Css = { 'border-collapse': 'collapse' };
    if (total) {
      css.width = twips(total);
      css['max-width'] = '100%';
      css['table-layout'] = 'fixed';
    } else {
      css.width = '100%';
    }
    const jc = attr(kid(tblPr, 'jc'), 'val');
    if (jc === 'center') css.margin = '0 auto';
    if (jc === 'right' || jc === 'end') css.margin = '0 0 0 auto';
    const indent = num(kid(tblPr, 'tblInd'), 'w');
    if (!css.margin && indent && indent > 0) css['margin-left'] = twips(indent);
    const columns: RawNode[] = total
      ? [
          {
            kind: 'raw',
            html: `<colgroup>${grid.map((width) => `<col style="width:${round((width / total) * 100)}%">`).join('')}</colgroup>`,
          },
        ]
      : [];
    return {
      kind: 'el',
      tag: 'table',
      css,
      id: `t${++this.blockCount}`,
      children: [...columns, ...out],
    };
  }

  /** Rows and cells can sit inside content controls (w:sdt). */
  private unwrap(parent: XmlElement, name: string): XmlElement[] {
    return kids(parent).flatMap((el) => {
      if (local(el) === name) return [el];
      if (/^(sdt|sdtContent|ins)$/.test(local(el))) return this.unwrap(el, name);
      return [];
    });
  }

  private blocks(parent: XmlElement, inherited: Css): LayoutNode[] {
    return kids(parent).flatMap((el) => {
      switch (local(el)) {
        case 'p':
          return this.paragraph(el, inherited);
        case 'tbl':
          return [this.table(el, inherited)];
        case 'sdt':
        case 'sdtContent':
        case 'ins':
          return this.blocks(el, inherited);
        default:
          return [];
      }
    });
  }

  /**
   * Word often gives no font to an empty box: what the app writes there takes the look of
   * most of the text, instead of the browser's default.
   */
  private dressEmptyBoxes(nodes: LayoutNode[]) {
    const texts = nodes.flatMap(textsOf);
    const weight = new Map<string, number>();
    for (const { text, css } of texts) {
      const { 'font-family': family, 'font-size': size, color } = css;
      const key = JSON.stringify({
        ...(family && { 'font-family': family }),
        ...(size && { 'font-size': size }),
        ...(color && { color }),
      });
      if (text.trim()) weight.set(key, (weight.get(key) || 0) + text.trim().length);
    }
    const common = Array.from(weight).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!common) return;
    const plain = JSON.stringify(this.defaultRun);
    for (const node of texts) {
      if (!node.text.trim() && JSON.stringify(node.css) === plain) {
        node.css = JSON.parse(common);
      }
    }
  }

  async read(): Promise<DocxLayout> {
    await this.loadStyles();
    const root = await this.xml('word/document.xml');
    const body = kid(root, 'body');
    if (!body) throw new Error('Documento Word senza contenuto');
    const section = kid(body, 'sectPr');
    const size = kid(section, 'pgSz');
    const margin = kid(section, 'pgMar');
    const page: Css = {
      width: twips(num(size, 'w') || 11906),
      'max-width': '100%',
      'box-sizing': 'border-box',
      margin: '0 auto',
      padding: (['top', 'right', 'bottom', 'left'] as const)
        .map((side) => twips(Math.max(200, Math.abs(num(margin, side) ?? 1000))))
        .join(' '),
    };

    const part = async (kind: 'header' | 'footer') => {
      await this.loadRels('word/document.xml');
      const refs = kids(section, `${kind}Reference`);
      const first = kid(section, 'titlePg') && isOn(kid(section, 'titlePg')!);
      const ref =
        (first && refs.find((el) => attr(el, 'type') === 'first')) ||
        refs.find((el) => attr(el, 'type') === 'default') ||
        refs[0];
      const path = ref && this.rels.get(attr(ref, 'id'));
      if (!path?.startsWith('word/')) return [];
      const content = await this.xml(path);
      await this.loadRels(path);
      return content ? this.blocks(content, {}) : [];
    };
    const header = await part('header');
    await this.loadRels('word/document.xml');
    const content = this.blocks(body, {});
    const footer = await part('footer');
    const nodes = [...header, ...content, ...footer];
    this.dressEmptyBoxes(nodes);
    return { page, nodes };
  }
}

export async function readDocxLayout(buffer: Buffer): Promise<DocxLayout> {
  return new Reader(await JSZip.loadAsync(buffer)).read();
}

/* ---------- output ---------- */

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function isElement(node: LayoutNode): node is ElementNode {
  return node.kind === 'el';
}

export function textsOf(node: LayoutNode): TextNode[] {
  if (node.kind === 'text') return [node];
  return isElement(node) ? node.children.flatMap(textsOf) : [];
}

/** What the AI reads: every piece of text with its name, and no styling at all. */
export function describeLayout(layout: DocxLayout): string {
  const show = (node: LayoutNode): string => {
    if (node.kind === 'text') return `[${node.id}]${escapeHtml(node.text)}`;
    if (node.kind === 'img') return '(immagine)';
    if (node.kind === 'raw') return node.html.startsWith('<') ? '' : ' ';
    if (node.tag === 'br') return ' / ';
    const inner = node.children.map(show).join('');
    if (node.tag === 'p' || node.tag === 'div') return `${inner}\n`;
    const name = node.id ? ` id="${node.id}"` : '';
    return `<${node.tag}${name}>${inner.trim()}</${node.tag}>${node.tag === 'td' ? '' : '\n'}`;
  };
  return layout.nodes.map(show).join('');
}

/** Prints the page; equal styles share one class, so the template stays small. */
export function renderLayout(layout: DocxLayout): string {
  const classes = new Map<string, string>();
  const classOf = (css: Css): string => {
    const text = Object.entries(css)
      .map(([key, value]) => `${key}:${value}`)
      .join(';');
    if (!text) return '';
    if (!classes.has(text)) classes.set(text, `m${classes.size + 1}`);
    return ` class="${classes.get(text)}"`;
  };
  const print = (node: LayoutNode): string => {
    switch (node.kind) {
      case 'raw':
        return node.html;
      case 'img':
        return `<img src="${node.src}" alt=""${classOf(node.css)}>`;
      case 'text': {
        const text = escapeHtml(node.text).replace(/ {2}/g, '&nbsp; ');
        return `<span${classOf(node.css)}>${text || '&nbsp;'}</span>`;
      }
      default: {
        if (node.tag === 'br') return '<br>';
        const attrs = Object.entries(node.attrs || {})
          .map(([key, value]) => ` ${key}="${value}"`)
          .join('');
        return `<${node.tag}${classOf(node.css)}${attrs}>${node.children.map(print).join('')}</${node.tag}>`;
      }
    }
  };
  const body = `<div${classOf(layout.page)}>${layout.nodes.map(print).join('\n')}</div>`;
  const css = Array.from(classes, ([text, name]) => `.${name}{${text}}`).join('\n');
  return `<!DOCTYPE html><html lang="it"><head><style>body{margin:0}td{overflow-wrap:break-word}\n${css}</style></head><body>${body}</body></html>`;
}
