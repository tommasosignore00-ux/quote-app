import { preferredTemplate, rememberTemplate } from '../../lib/templateChoice';

describe('template used for quotes', () => {
  beforeEach(() => window.localStorage.clear());

  it('is the company template as soon as there is one', () => {
    expect(preferredTemplate('u1', null)).toBe('classic');
    expect(preferredTemplate('u1', '<p>mio</p>')).toBe('custom');
  });

  it('stays the one picked last, for that user only', () => {
    rememberTemplate('u1', 'minimal', '<p>mio</p>');
    expect(preferredTemplate('u1', '<p>mio</p>')).toBe('minimal');
    expect(preferredTemplate('u2', '<p>mio</p>')).toBe('custom');
  });

  it('goes back to the company template when a new one is uploaded', () => {
    rememberTemplate('u1', 'classic', null);
    expect(preferredTemplate('u1', '<p>mio</p>')).toBe('custom');
    rememberTemplate('u1', 'classic', '<p>mio</p>');
    expect(preferredTemplate('u1', '<p>nuovo</p>')).toBe('custom');
  });

  it('falls back to the standard one when the company template is removed', () => {
    rememberTemplate('u1', 'custom', '<p>mio</p>');
    expect(preferredTemplate('u1', null)).toBe('classic');
  });
});
