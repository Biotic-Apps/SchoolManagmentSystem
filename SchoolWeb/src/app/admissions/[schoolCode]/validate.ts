// Same rules as the API DTOs (PHONE_PATTERN / ID_NUMBER_PATTERN), checked before submit so "abc"
// is caught on the form instead of coming back as an API error (audit W13).
const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{6,19}$/;
const CNIC_PATTERN = /^\d{5}-?\d{7}-?\d$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ApplicationFormValues {
  branchId: string;
  sessionId: string;
  classId: string;
  firstName: string;
  lastName: string;
  dob: string;
  gender: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string;
  guardianCnic: string;
}

export type ApplicationField = keyof ApplicationFormValues;
export type ApplicationErrors = Partial<Record<ApplicationField, string>>;

/** Input id of each field, in form order (the first invalid one gets focus). */
export const FIELD_IDS: Record<ApplicationField, string> = {
  branchId: "adm-branch",
  sessionId: "adm-academic-session",
  classId: "adm-class",
  firstName: "adm-first-name",
  lastName: "adm-last-name",
  dob: "adm-date-of-birth",
  gender: "adm-gender",
  guardianName: "adm-guardian-name",
  guardianRelation: "adm-relation",
  guardianPhone: "adm-phone-number",
  guardianEmail: "adm-email",
  guardianCnic: "adm-cnic",
};

/**
 * Every problem of the public form at once, shown under each field (live QA: the browser's own
 * bubbles showed one error at a time on phones and marked nothing as required).
 */
export function validateApplication(values: ApplicationFormValues, today: string): ApplicationErrors {
  const errors: ApplicationErrors = {};
  if (!values.branchId) errors.branchId = "Choose a branch.";
  if (!values.sessionId) errors.sessionId = values.branchId ? "Choose a session." : "Choose a branch first.";
  if (!values.classId) errors.classId = "Choose a class.";
  if (!values.firstName.trim()) errors.firstName = "Enter the first name.";
  if (!values.lastName.trim()) errors.lastName = "Enter the last name.";
  if (!values.dob) errors.dob = "Enter the date of birth.";
  else if (values.dob > today) errors.dob = "Date of birth cannot be in the future.";
  if (!values.gender) errors.gender = "Choose a gender.";
  if (values.guardianName.trim().length < 2) errors.guardianName = "Enter the guardian's full name.";
  if (!values.guardianRelation) errors.guardianRelation = "Choose the relation.";
  const phone = values.guardianPhone.trim();
  if (!phone) errors.guardianPhone = "Enter a phone number.";
  else if (!PHONE_PATTERN.test(phone)) errors.guardianPhone = "Enter a valid phone number, e.g. 03001234567.";
  const email = values.guardianEmail.trim();
  if (email && !EMAIL_PATTERN.test(email)) errors.guardianEmail = "Enter a valid email address.";
  const cnic = values.guardianCnic.trim();
  if (cnic && !CNIC_PATTERN.test(cnic)) errors.guardianCnic = "CNIC must be 13 digits, e.g. 35202-1234567-1.";
  return errors;
}

/** The first field with a problem, in form order. */
export function firstInvalid(errors: ApplicationErrors): ApplicationField | null {
  return (Object.keys(FIELD_IDS) as ApplicationField[]).find((field) => errors[field]) ?? null;
}
