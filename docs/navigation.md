# Navigation Catalogue (shared contract: API, Web, Android)

Both clients keep the same catalogue. Ids, labels and permission keys must be identical everywhere.

**Menu rule** — permissions and menus are different things:
- For a **system role**, the menu = that role's default list below, filtered by the permissions the user holds. Permissions outside the list (e.g. a teacher's `guardians.view`, `health.view`, `sessions.view`) are used *inside* other screens (messages, attendance, profile) and never add a menu entry.
- For a **custom role** (created in Roles & Permissions), the menu = every catalogue entry whose `.view` permission the role holds, in catalogue order.
- With multiple roles, the menu follows the **active** role context only.

## Role keys
`SUPER_ADMIN, PRINCIPAL, COORDINATOR, HEAD_TEACHER, TEACHER, HELPER, ACCOUNTANT, PARENT`

## Catalogue

| id | Label | Permission | Icon (lucide / material) |
|---|---|---|---|
| dashboard | Dashboard | `dashboard.view` | layout-dashboard / Dashboard |
| schools | Schools | `schools.view` | school / School |
| branches | Branches | `branches.view` | building-2 / Apartment |
| users | Principals & Admin Users | `users.view` | user-cog / ManageAccounts |
| roles | Roles & Permissions | `roles.view` | shield-check / AdminPanelSettings |
| sessions | Sessions & Calendar | `sessions.view` | calendar-days / CalendarMonth |
| classes | Classes, Sections & Subjects | `classes.view` | layers / Layers |
| admissions | Admissions | `admissions.view` | clipboard-list / Assignment |
| students | Students | `students.view` | graduation-cap / School |
| guardians | Parents & Guardians | `guardians.view` | users / FamilyRestroom |
| staff | Teachers & Helpers | `staff.view` | id-card / Badge |
| timetable | Timetable | `timetable.view` | clock / Schedule |
| diary | Daily Diary & Homework | `diary.view` | notebook-pen / EditNote |
| activities | Activities & Events | `activities.view` | trophy / EmojiEvents |
| notices | Notices | `notices.view` | megaphone / Campaign |
| attendance | Attendance & Leave | `attendance.view` | calendar-check / FactCheck |
| exams | Exams & Results | `exams.view` | file-check / Grading |
| progress | Student Progress | `progress.view` | trending-up / TrendingUp |
| fees | Fees & Dues | `fees.view` | wallet / AccountBalanceWallet |
| payroll | Salary & Payroll | `payroll.view` | banknote / Payments |
| expenses | Expenses & Vendors | `expenses.view` | receipt / ReceiptLong |
| inventory | Inventory & Purchasing | `inventory.view` | package / Inventory2 |
| health | Health & Safety | `health.view` | heart-pulse / HealthAndSafety |
| pickup | Pickup & Departure | `pickup.view` | door-open / DirectionsWalk |
| messages | Messages | `messages.view` | message-square / Chat |
| meetings | Meetings & Appointments | `meetings.view` | calendar-clock / EventAvailable |
| complaints | Complaints | `complaints.view` | message-square-warning / ReportProblem |
| certificates | Certificates | `certificates.view` | award / WorkspacePremium |
| approvals | Approvals | `approvals.view` | check-circle / TaskAlt |
| reports | Reports & History | `reports.view` | bar-chart-3 / BarChart |
| my_salary | My Attendance, Leave & Salary | `self.payroll.view` | wallet-cards / AccountBalance |
| settings | Settings & Backups | `settings.view` | settings / Settings |
| profile | Profile & Security | `profile.view` | user-circle / AccountCircle |

## Default menus by role (order)

- **SUPER_ADMIN**: dashboard, schools, branches, users, roles, sessions, classes, students, admissions, guardians, staff, timetable, diary, homework, activities, notices, attendance, exams, question_bank, fees, payroll, expenses, inventory, accounts, health, pickup, complaints, certificates, approvals, reports, settings, profile
- **PRINCIPAL**: dashboard, branches (label "Branch & Calendar"), users, classes, students, admissions, guardians, staff, timetable, attendance, diary, homework, activities, notices, exams, question_bank, fees, payroll, expenses, inventory, accounts, health, pickup, messages, meetings, complaints, certificates, approvals, reports, my_salary, settings (label "Settings"), profile
- **COORDINATOR / HEAD_TEACHER**: dashboard, classes, students, staff, timetable, attendance, diary, homework, activities, notices, exams, progress, health, pickup, messages, meetings, complaints, approvals, my_salary, profile (COORDINATOR also gets question_bank, payroll and reports before my_salary)
- **TEACHER**: dashboard, classes (label "My Classes & Students"), timetable, attendance, diary, homework, activities, notices, exams, question_bank, progress, messages, meetings, complaints, my_salary, profile
- **HELPER**: dashboard, classes, attendance, diary, activities, notices, complaints, my_salary, profile
- **ACCOUNTANT**: dashboard, students, fees, payroll, expenses, inventory, accounts, notices, complaints, reports, my_salary, profile
- **PARENT** (child switcher on top): dashboard (label "Home"), students (label "Child Profile"), diary, homework, attendance, progress (label "Progress & Results"), timetable (label "Timetable, Calendar & Activities"), fees (label "Fees, Dues & Receipts"), certificates, messages (label "Messages, Notices & Requests"), meetings, complaints, profile

`my_salary` is in every staff role's menu, the principal's included (owner decision 2026-12-08: the principal is salaried staff too). It shows only the signed-in user's own staff record — attendance, leave and payslips (`GET /payslips/me`, `GET /staff-attendance/me`, own leave); users without a staff record see an empty state. SUPER_ADMIN has no staff record and no `my_salary` entry.

Notices (decision C12): every staff role holds `notices.view` and sees the notices addressed to it (whole school, its branch, staff-only, its sections/classes). Roles without `notices.add` (helper, accountant) get the read-only feed; management reach (drafts and every notice of the branch) needs a notice-writing permission. Writing stays with `notices.add` holders (teachers only for their own sections) and publishing with `notices.publish` holders (principal, super admin); others' drafts go through approval.

Label overrides per role live next to the catalogue in each client (`labelFor(role, id)`).
