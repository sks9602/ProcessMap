import { describe, expect, it } from 'vitest';
import { getPasswordRequirements, validateEmail, validatePassword } from './authValidation';

describe('authentication validation', () => {
  it('requires the account ID to be an email address', () => {
    expect(validateEmail('designer')).not.toBeNull();
    expect(validateEmail('designer@example.com')).toBeNull();
  });

  it('requires length, letters, numbers, and a special character', () => {
    expect(validatePassword('Password1')).not.toBeNull();
    expect(validatePassword('Pass1!')).not.toBeNull();
    expect(validatePassword('Process1!')).toBeNull();
    expect(getPasswordRequirements('Process1!').every(requirement => requirement.met)).toBe(true);
  });
});
