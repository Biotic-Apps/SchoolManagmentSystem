package com.schoolapp.core.network.dto.auth

import kotlinx.serialization.Serializable

/** Reset with the long token from the link. */
@Serializable
data class ResetPasswordRequestDto(val token: String, val newPassword: String)

/** Reset with the 6-digit code, typed together with the email or phone it was sent for. */
@Serializable
data class ResetPasswordWithCodeRequestDto(val identifier: String, val code: String, val newPassword: String)
