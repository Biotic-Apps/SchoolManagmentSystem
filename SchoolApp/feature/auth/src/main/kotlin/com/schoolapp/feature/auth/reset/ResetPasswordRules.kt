package com.schoolapp.feature.auth.reset

/** Same rule as Change password (contract): at least 8 characters with a letter, a number and a special character. */
internal object ResetPasswordRules {
    private const val MIN_LENGTH = 8
    private const val CODE_LENGTH = 6

    fun token(value: String): ResetFieldError? = if (value.isBlank()) ResetFieldError.REQUIRED else null

    /** The 6-digit code is matched to an account by email or phone; an old long reset token is not. */
    fun identifier(value: String, token: String): ResetFieldError? =
        if (value.isBlank() && isSixDigitCode(token)) ResetFieldError.REQUIRED else null

    fun isSixDigitCode(token: String): Boolean = token.filterNot(Char::isWhitespace).let {
        it.length == CODE_LENGTH && it.all(Char::isDigit)
    }

    fun new(value: String): ResetFieldError? = when {
        value.isEmpty() -> ResetFieldError.REQUIRED
        value.length < MIN_LENGTH -> ResetFieldError.TOO_SHORT
        value.none(Char::isLetter) || value.none(Char::isDigit) || value.all(Char::isLetterOrDigit) ->
            ResetFieldError.NEEDS_LETTER_AND_DIGIT
        else -> null
    }

    fun confirm(value: String, new: String): ResetFieldError? = when {
        value.isEmpty() -> ResetFieldError.REQUIRED
        value != new -> ResetFieldError.MISMATCH
        else -> null
    }
}
