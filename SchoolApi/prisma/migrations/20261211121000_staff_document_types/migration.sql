-- Certification QA: staff documents only offered the student list (birth certificate, B-Form,
-- previous result, leaving certificate). Staff files need contract, degree and experience letter.
ALTER TYPE "document_type" ADD VALUE IF NOT EXISTS 'CONTRACT' BEFORE 'OTHER';
ALTER TYPE "document_type" ADD VALUE IF NOT EXISTS 'DEGREE' BEFORE 'OTHER';
ALTER TYPE "document_type" ADD VALUE IF NOT EXISTS 'EXPERIENCE_LETTER' BEFORE 'OTHER';
