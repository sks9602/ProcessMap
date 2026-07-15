import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthModal } from './AuthModal';

/** Renders the authentication gateway with stable mock callbacks. */
function renderAuthModal() {
  const onLogin = vi.fn().mockResolvedValue(undefined);
  const onSignup = vi.fn().mockResolvedValue(undefined);
  const onOAuthLogin = vi.fn().mockResolvedValue(undefined);
  render(<AuthModal initialMode="LOGIN" isOpen onClose={vi.fn()} onLogin={onLogin} onSignup={onSignup} onOAuthLogin={onOAuthLogin} />);
  return { onLogin, onSignup, onOAuthLogin };
}

describe('AuthModal', () => {
  it('opens Sign Up with the required registration fields', () => {
    renderAuthModal();
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

    expect(screen.getByLabelText('ID · Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument();
  });

  it('blocks login until email and password policy are valid', async () => {
    const { onLogin } = renderAuthModal();
    fireEvent.change(screen.getByLabelText('ID · Email'), { target: { value: 'invalid-id' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'weak' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('올바른 이메일 주소 형식');
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('offers Google, Naver, and Kakao mock OAuth login', () => {
    const { onOAuthLogin } = renderAuthModal();

    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Naver' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Kakao' }));

    expect(onOAuthLogin).toHaveBeenCalledWith('kakao');
  });
});
