export const PASSWORD_MIN_LENGTH = 8;
export const LOGIN_ID_MAX_LENGTH = 30;

export interface PasswordRequirement {
  label: string;
  met: boolean;
}

/** Validates that the account ID uses a practical email-address shape. */
export function validateEmail(email: string): string | null {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) return '이메일 주소를 입력해 주세요.';
  if (normalizedEmail.length > LOGIN_ID_MAX_LENGTH) {
    return `이메일 ID는 ${LOGIN_ID_MAX_LENGTH}자 이하로 입력해 주세요.`;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return '올바른 이메일 주소 형식으로 입력해 주세요.';
  }
  return null;
}

/** Returns the password policy as individually renderable validation states. */
export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    { label: `${PASSWORD_MIN_LENGTH}자 이상`, met: password.length >= PASSWORD_MIN_LENGTH },
    { label: '영문 포함', met: /[A-Za-z]/.test(password) },
    { label: '숫자 포함', met: /\d/.test(password) },
    { label: '특수문자 포함', met: /[^A-Za-z0-9\s]/.test(password) },
  ];
}

/** Validates password length and the required letter, number, and symbol mix. */
export function validatePassword(password: string): string | null {
  if (!password) return '패스워드를 입력해 주세요.';
  if (getPasswordRequirements(password).some(requirement => !requirement.met)) {
    return `패스워드는 ${PASSWORD_MIN_LENGTH}자 이상이며 영문, 숫자, 특수문자를 모두 포함해야 합니다.`;
  }
  return null;
}
