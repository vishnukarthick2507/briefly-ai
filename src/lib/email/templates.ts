export type NotificationType =
  | "account_verification"
  | "password_reset"
  | "submission_confirmation"
  | "admin_submission"
  | "developer_review_assignment"
  | "clarification_requested"
  | "developer_feedback"
  | "submission_accepted"
  | "submission_rejected";

export interface EmailTemplateData {
  recipientName?: string | null;
  projectTitle?: string | null;
  subject?: string | null;
  message?: string | null;
  reason?: string | null;
  actionUrl?: string | null;
  submissionVersion?: number | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clean(value: string | null | undefined, max = 400): string {
  return (value ?? "").trim().slice(0, max);
}

/**
 * Reusable notification templates. They carry only the minimum project context
 * (title, status, short feedback). They never include the full idea, SRS,
 * requirements, or private notes.
 */
export function renderEmailTemplate(
  type: NotificationType,
  data: EmailTemplateData,
): RenderedEmail {
  const name = clean(data.recipientName, 120) || "Hello";
  const title = clean(data.projectTitle, 160);
  const subjectLine = clean(data.subject, 160);
  const message = clean(data.message, 600);
  const reason = clean(data.reason, 600);
  const actionUrl = clean(data.actionUrl, 500);
  const version = data.submissionVersion ? ` version ${data.submissionVersion}` : "";

  const lines: string[] = [];
  let subject = "Briefly AI notification";

  switch (type) {
    case "account_verification":
      subject = "Verify your Briefly AI email address";
      lines.push("Confirm your email address to activate your Briefly AI workspace.");
      lines.push("If you did not create this account, you can ignore this email.");
      break;
    case "password_reset":
      subject = "Reset your Briefly AI password";
      lines.push("Use the secure link in this email to choose a new password.");
      lines.push("The link expires after a short time. If you did not request it, ignore this email.");
      break;
    case "submission_confirmation":
      subject = `Submission received${title ? `: ${title}` : ""}`;
      lines.push(`Your project brief${version ? ` (${version.trim()})` : ""} was submitted for developer review.`);
      lines.push("You can follow progress in your Briefly AI workspace.");
      break;
    case "admin_submission":
      subject = `New project submitted for review${title ? `: ${title}` : ""}`;
      lines.push(`A new project brief has been submitted for developer review.`);
      lines.push("Open the project workspace to read the brief and record your decision.");
      break;
    case "developer_review_assignment":
      subject = `Project assigned for review${title ? `: ${title}` : ""}`;
      lines.push("A submitted project is ready for your developer review.");
      lines.push("Open the project workspace to read the brief and record your decision.");
      break;
    case "clarification_requested":
      subject = `Clarification requested${title ? `: ${title}` : ""}`;
      lines.push("The reviewer requested clarification on your submitted project.");
      if (subjectLine) lines.push(`Subject: ${subjectLine}`);
      if (message) lines.push(`Message: ${message}`);
      lines.push("Reply in your Briefly AI workspace, update the brief if needed, and resubmit.");
      break;
    case "developer_feedback":
      subject = `Reviewer feedback${title ? `: ${title}` : ""}`;
      lines.push("The reviewer added feedback to your project.");
      if (message) lines.push(`Feedback: ${message}`);
      if (reason) lines.push(`Reason: ${reason}`);
      break;
    case "submission_accepted":
      subject = `Project accepted${title ? `: ${title}` : ""}`;
      lines.push(`Your submitted brief${version ? ` (${version.trim()})` : ""} was accepted.`);
      if (reason) lines.push(`Reviewer note: ${reason}`);
      break;
    case "submission_rejected":
      subject = `Project changes requested${title ? `: ${title}` : ""}`;
      lines.push(`Your submitted brief${version ? ` (${version.trim()})` : ""} was not accepted in its current form.`);
      if (reason) lines.push(`Reviewer feedback: ${reason}`);
      lines.push("You can revise the project and submit a new version from your workspace.");
      break;
  }

  const textParts = [name === "Hello" ? "Hello," : `Hello ${name},`, "", ...lines];
  if (actionUrl) textParts.push("", actionUrl);
  textParts.push("", "Briefly AI", "This message was sent because of activity on your Briefly AI account.");

  const htmlLines = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
  const action = actionUrl
    ? `<p><a href="${escapeHtml(actionUrl)}">Open Briefly AI</a></p>`
    : "";
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5;color:#1f2937">
<p>${escapeHtml(name === "Hello" ? "Hello," : `Hello ${name},`)}</p>
${htmlLines}
${action}
<p style="color:#6b7280;font-size:12px">Briefly AI · This message was sent because of activity on your Briefly AI account.</p>
</body></html>`;

  return { subject, html, text: textParts.join("\n") };
}
