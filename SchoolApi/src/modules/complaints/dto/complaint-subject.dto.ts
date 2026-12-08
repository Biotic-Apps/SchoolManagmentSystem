import { IsOptional, IsUUID } from 'class-validator';

/** Someone a complaint can be about: only what the picker needs. */
export class ComplaintSubjectDto {
  userId!: string;
  name!: string;
  /** e.g. "Class teacher, Maths" or a staff designation. */
  role!: string;
}

export class ComplaintSubjectsQueryDto {
  @IsOptional()
  @IsUUID()
  studentId?: string;
}
