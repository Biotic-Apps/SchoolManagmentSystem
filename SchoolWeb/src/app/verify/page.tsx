import { redirect } from "next/navigation";

/** "/verify" is what people are told to type; the form lives at /verify/certificate (audit W3). */
export default function VerifyPage() {
  redirect("/verify/certificate");
}
