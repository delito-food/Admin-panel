'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Eye,
    EyeOff,
    AlertCircle,
    CheckCircle2,
    ArrowRight,
    AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { takeSignOutReason } from '@/lib/admin-session-client';

export default function LoginPage() {
    const { user, login, isConfigured } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [touched, setTouched] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if (user) {
            router.push('/');
        }
    }, [user, router]);

    // This device was signed out from Settings → Security on another device
    useEffect(() => {
        if (takeSignOutReason() === 'revoked') {
            setError('This device was signed out from another session. Sign in again to continue.');
        }
    }, []);

    const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    const validations = useMemo(() => ({
        email: isValidEmail(email),
        password: password.length >= 8,
    }), [email, password]);

    const handleBlur = (field: string) => {
        setTouched(prev => ({ ...prev, [field]: true }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const success = await login(email, password);
        if (success) {
            router.push('/');
        } else {
            setError('Invalid email or password');
        }

        setLoading(false);
    };

    const isSuccess = error.includes('created');
    const fieldState = (field: 'email' | 'password') =>
        touched[field] ? (validations[field] ? 'is-valid' : 'is-invalid') : '';

    return (
        <div className="signin">
            <motion.main
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
                className="signin-card"
            >
                {/* Brand */}
                <div className="signin-brand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/delito-mark.png" alt="Delito" width={64} height={64} />
                </div>
                <h1 className="signin-title">Sign in to Sangyaan</h1>
                <p className="signin-sub">The Delito admin panel</p>

                {/* Firebase configuration warning */}
                {!isConfigured && (
                    <div className="signin-alert is-warning">
                        <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                        <div>
                            <p style={{ fontWeight: 600, marginBottom: 4 }}>Firebase isn&apos;t configured</p>
                            <p style={{ color: 'var(--foreground-secondary)' }}>
                                Create <code className="signin-code">.env.local</code> in the admin-dashboard folder with your Firebase credentials.
                            </p>
                        </div>
                    </div>
                )}

                {/* Error / success message */}
                <AnimatePresence>
                    {error && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            style={{ overflow: 'hidden' }}
                        >
                            <div className={`signin-alert ${isSuccess ? 'is-success' : 'is-error'}`} role="alert">
                                {isSuccess ? <CheckCircle2 size={18} style={{ flexShrink: 0 }} /> : <AlertCircle size={18} style={{ flexShrink: 0 }} />}
                                <p>{error}</p>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <form onSubmit={handleSubmit}>
                    {/* Grouped fields, like an Apple ID sign-in */}
                    <div className="signin-fields">
                        <label className={`signin-field ${fieldState('email')}`}>
                            <span className="signin-label">Email</span>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                onBlur={() => handleBlur('email')}
                                placeholder="admin@delito.com"
                                autoComplete="username"
                                inputMode="email"
                                autoCapitalize="none"
                                spellCheck={false}
                                required
                            />
                            {touched.email && (
                                validations.email
                                    ? <CheckCircle2 size={18} className="signin-field-icon" style={{ color: 'var(--accent-success)' }} />
                                    : <AlertCircle size={18} className="signin-field-icon" style={{ color: 'var(--accent-error)' }} />
                            )}
                        </label>
                        <label className={`signin-field ${fieldState('password')}`}>
                            <span className="signin-label">Password</span>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                onBlur={() => handleBlur('password')}
                                placeholder="Required"
                                autoComplete="current-password"
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="signin-eye"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </label>
                    </div>

                    {/* Remember me & forgot */}
                    <div className="signin-row">
                        <label className="signin-remember">
                            <button
                                type="button"
                                role="switch"
                                aria-checked={rememberMe}
                                onClick={() => setRememberMe(!rememberMe)}
                                className="switch"
                                style={{ transform: 'scale(0.8)', transformOrigin: 'left center', marginRight: -8 }}
                            />
                            <span>Remember me</span>
                        </label>
                        <button type="button" className="signin-link">
                            Forgot password?
                        </button>
                    </div>

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={loading}
                        className="btn btn-primary signin-submit"
                    >
                        {loading ? (
                            <>
                                <motion.span
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                                    className="signin-spinner"
                                />
                                Signing in…
                            </>
                        ) : (
                            <>
                                Sign in
                                <ArrowRight size={17} />
                            </>
                        )}
                    </button>
                </form>
            </motion.main>

            <p className="signin-foot">© 2026 Delito. All rights reserved.</p>

            <style jsx>{`
                .signin {
                    min-height: 100vh;
                    min-height: 100dvh;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: calc(24px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom));
                    background: var(--background);
                }
                :global(.signin-card) {
                    width: 100%;
                    max-width: 420px;
                    padding: 40px 36px 32px;
                    background: var(--surface);
                    border-radius: 24px;
                    box-shadow: var(--shadow-card);
                    text-align: center;
                }
                .signin-brand {
                    display: flex;
                    justify-content: center;
                    margin-bottom: 16px;
                }
                .signin-title {
                    font-size: 1.75rem;
                    font-weight: 700;
                    letter-spacing: -0.025em;
                    line-height: 1.15;
                    color: var(--foreground);
                }
                .signin-sub {
                    margin-top: 6px;
                    margin-bottom: 28px;
                    font-size: 0.9375rem;
                    color: var(--foreground-secondary);
                }
                .signin-alert {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                    margin-bottom: 16px;
                    padding: 12px 14px;
                    border-radius: 12px;
                    font-size: 0.8125rem;
                    line-height: 1.45;
                    text-align: left;
                }
                .signin-alert.is-warning {
                    background: rgba(245, 158, 11, 0.12);
                    color: #B45309;
                }
                .signin-alert.is-error {
                    background: rgba(233, 25, 12, 0.08);
                    color: var(--accent-error);
                }
                .signin-alert.is-success {
                    background: rgba(16, 185, 129, 0.1);
                    color: #047857;
                }
                .signin-code {
                    padding: 1px 6px;
                    border-radius: 5px;
                    background: var(--fill);
                    font-size: 0.75rem;
                }
                .signin-fields {
                    border: 1px solid var(--border-strong);
                    border-radius: 14px;
                    overflow: hidden;
                    background: var(--surface);
                    text-align: left;
                    transition: box-shadow 150ms ease, border-color 150ms ease;
                }
                .signin-fields:focus-within {
                    border-color: var(--primary);
                    box-shadow: var(--ring);
                }
                .signin-field {
                    position: relative;
                    display: block;
                    padding: 9px 44px 9px 16px;
                    cursor: text;
                }
                .signin-field + .signin-field {
                    border-top: 1px solid var(--separator);
                }
                .signin-label {
                    display: block;
                    font-size: 0.75rem;
                    font-weight: 500;
                    color: var(--foreground-secondary);
                }
                .signin-field.is-invalid .signin-label {
                    color: var(--accent-error);
                }
                .signin-field input {
                    width: 100%;
                    padding: 2px 0;
                    border: none;
                    outline: none;
                    background: transparent;
                    color: var(--foreground);
                    font: inherit;
                    font-size: 1.0625rem;
                    letter-spacing: -0.015em;
                    box-shadow: none;
                }
                .signin-field input::placeholder {
                    color: var(--foreground-tertiary);
                }
                :global(.signin-field-icon),
                .signin-eye {
                    position: absolute;
                    right: 14px;
                    top: 50%;
                    transform: translateY(-50%);
                }
                .signin-eye {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 32px;
                    height: 32px;
                    right: 8px;
                    border: none;
                    border-radius: 50%;
                    background: transparent;
                    color: var(--foreground-secondary);
                    cursor: pointer;
                }
                .signin-eye:hover {
                    background: var(--fill);
                }
                .signin-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    margin: 16px 0 20px;
                }
                .signin-remember {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 0.875rem;
                    color: var(--foreground-secondary);
                    cursor: pointer;
                }
                .signin-link {
                    padding: 0;
                    border: none;
                    background: none;
                    font: inherit;
                    font-size: 0.875rem;
                    color: var(--primary);
                    cursor: pointer;
                }
                .signin-link:hover {
                    text-decoration: underline;
                }
                :global(.signin-submit) {
                    width: 100%;
                    min-height: 50px;
                    font-size: 1.0625rem;
                }
                :global(.signin-spinner) {
                    width: 18px;
                    height: 18px;
                    border: 2px solid rgba(255, 255, 255, 0.35);
                    border-top-color: #fff;
                    border-radius: 50%;
                    display: inline-block;
                }
                .signin-foot {
                    margin-top: 24px;
                    font-size: 0.75rem;
                    color: var(--foreground-tertiary);
                }
                @media (max-width: 480px) {
                    .signin {
                        justify-content: flex-start;
                        padding-top: calc(48px + env(safe-area-inset-top));
                        background: var(--surface);
                    }
                    :global(.signin-card) {
                        padding: 8px 4px 0;
                        box-shadow: none;
                        border-radius: 0;
                    }
                }
            `}</style>
        </div>
    );
}
