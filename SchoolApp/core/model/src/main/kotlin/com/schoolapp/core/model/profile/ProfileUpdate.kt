package com.schoolapp.core.model.profile

/** Fields to change on `PATCH /me`; null means unchanged. */
data class ProfileUpdate(
    val name: String? = null,
    val email: String? = null,
    val phone: String? = null,
    /** Needed when email or phone change (they are sign-in identifiers). */
    val currentPassword: String? = null,
) {
    val isEmpty: Boolean get() = name == null && email == null && phone == null
}
