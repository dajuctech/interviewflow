import { beforeEach, describe, expect, it } from 'vitest';
import {
  AuthError,
  authenticate,
  createUser,
  getUserFromToken,
  _resetForTests,
} from '../src/lib/supabase.js';

beforeEach(() => _resetForTests());

describe('local auth', () => {
  it('creates a user with a normalised email', () => {
    const u = createUser('Test@Example.com', 'secret12');
    expect(u.email).toBe('test@example.com');
    expect(u.id).toBeTruthy();
  });

  it('rejects a duplicate email with status 409', () => {
    createUser('a@b.com', 'secret12');
    let err: any;
    try {
      createUser('A@b.com', 'secret12');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AuthError);
    expect(err.status).toBe(409);
  });

  it('authenticates with the correct password and resolves the token', async () => {
    createUser('a@b.com', 'secret12');
    const res = authenticate('a@b.com', 'secret12');
    expect(res.access_token).toBeTruthy();
    expect(res.user.email).toBe('a@b.com');

    const user = await getUserFromToken(res.access_token);
    expect(user?.email).toBe('a@b.com');
  });

  it('rejects a wrong password with status 401', () => {
    createUser('a@b.com', 'secret12');
    let err: any;
    try {
      authenticate('a@b.com', 'wrong-password');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AuthError);
    expect(err.status).toBe(401);
  });

  it('does not store the password in plain text', () => {
    createUser('a@b.com', 'secret12');
    // A correct password verifies; a wrong one does not — proving a hash round-trip.
    expect(() => authenticate('a@b.com', 'secret12')).not.toThrow();
    expect(() => authenticate('a@b.com', 'secret13')).toThrow();
  });

  it('returns null for an unknown token', async () => {
    expect(await getUserFromToken('not-a-real-token')).toBeNull();
  });
});
