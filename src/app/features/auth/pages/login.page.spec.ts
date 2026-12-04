import { loginErrorMessage } from './login.page';

describe('loginErrorMessage', () => {
  it('maps backend codes to friendly copy', () => {
    expect(loginErrorMessage({ code: 'invalid_credentials', status: 401 })).toMatch(/Incorrect/);
    expect(loginErrorMessage({ code: 'account_locked', status: 401 })).toMatch(/locked/);
    expect(loginErrorMessage({ code: 'no_membership', status: 403 })).toMatch(/invite/);
    expect(loginErrorMessage({ code: 'network_error', status: 0 })).toMatch(/reach the server/);
  });

  it('falls back to the server detail for unknown codes', () => {
    expect(loginErrorMessage({ code: 'weird', status: 500, detail: 'Boom' })).toBe('Boom');
  });
});
