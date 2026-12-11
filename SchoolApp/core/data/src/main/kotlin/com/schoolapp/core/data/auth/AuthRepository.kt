package com.schoolapp.core.data.auth

import com.schoolapp.core.common.result.AppResult
import com.schoolapp.core.model.RoleRef
import com.schoolapp.core.model.SessionContext
import kotlinx.coroutines.flow.Flow

interface AuthRepository {
    val authState: Flow<AuthState>

    /** Current signed-in context, or null when signed out or a password change is pending. */
    val session: Flow<SessionContext?>

    suspend fun login(identifier: String, password: String): AppResult<LoginOutcome>

    /**
     * Asks the server to email a sign-in code to [email] (parents only). Always answers neutrally;
     * returns how many seconds to wait before another code may be requested.
     */
    suspend fun requestOtp(email: String): AppResult<Int>

    /** Signs in with the emailed [code]; same outcomes as [login]. */
    suspend fun verifyOtp(email: String, code: String): AppResult<LoginOutcome>

    /** Completes a [LoginOutcome.TwoFactorRequired] sign-in with a TOTP or recovery [code]. */
    suspend fun verifyTwoFactor(challengeId: String, code: String): AppResult<Unit>

    /** Always answers neutrally on the server side; the caller must not reveal whether the account exists. */
    suspend fun requestPasswordReset(identifier: String): AppResult<Unit>

    /**
     * [code] is the 6-digit code from the reset message (sent with [identifier]) or, for older
     * messages, the long reset token (then [identifier] is ignored).
     */
    suspend fun resetPassword(identifier: String, code: String, newPassword: String): AppResult<Unit>

    /** Re-fetches `/me` so role/permission changes apply; ends the session if the server rejects it. */
    suspend fun refreshSession(): AppResult<Unit>

    /** Sends `X-Active-Role` for [role] and reloads `/me`; the previous role is kept on failure. */
    suspend fun switchRole(role: RoleRef): AppResult<Unit>

    suspend fun selectChild(childId: String)

    suspend fun changePassword(currentPassword: String, newPassword: String): AppResult<Unit>

    suspend fun logout()

    suspend fun logoutAll(): AppResult<Unit>
}
