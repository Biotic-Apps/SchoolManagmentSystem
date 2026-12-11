// Mirrors passwordRule in lib/validation.ts and the API policy; the API also refuses common passwords.
export const PASSWORD_HINTS = [
  { id: "length", label: "At least 8 characters", test: (value: string) => value.length >= 8 },
  { id: "letter", label: "At least one letter (a–z or A–Z)", test: (value: string) => /[A-Za-z]/.test(value) },
  { id: "digit", label: "At least one number (0–9)", test: (value: string) => /[0-9]/.test(value) },
  {
    id: "special",
    label: "At least one special character, e.g. @ # $ % & * !",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
] as const;
