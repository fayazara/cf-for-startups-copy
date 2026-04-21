import { EmailMessage } from "cloudflare:email"
import { createMimeMessage } from "mimetext"
import { env } from "cloudflare:workers"

async function sendEmail(to: string, subject: string, body: string) {
  const msg = createMimeMessage()
  msg.setSender({ name: "Cloudflare for Startups", addr: env.SENDER_EMAIL })
  msg.setRecipient(to)
  msg.setSubject(subject)
  msg.addMessage({ contentType: "text/plain", data: body })

  const message = new EmailMessage(env.SENDER_EMAIL, to, msg.asRaw())
  try {
    await env.SEND_EMAIL.send(message)
  } catch (e) {
    console.error("Failed to send email:", e)
  }
}

export function sendSubmissionConfirmation(
  contactName: string,
  contactEmail: string,
  companyName: string
) {
  return sendEmail(
    contactEmail,
    "We received your Cloudflare for Startups application",
    [
      `Hi ${contactName},`,
      ``,
      `Thank you for applying to the Cloudflare for Startups program for ${companyName}.`,
      ``,
      `We have received your application and our team will review it shortly. You will hear back from us once the review is complete.`,
      ``,
      `Best,`,
      `Cloudflare for Startups Team`,
    ].join("\n")
  )
}

export function sendApprovalEmail(
  contactName: string,
  contactEmail: string,
  companyName: string,
  creditTier: number
) {
  return sendEmail(
    contactEmail,
    "Your Cloudflare for Startups application has been approved!",
    [
      `Hi ${contactName},`,
      ``,
      `Great news! Your application for ${companyName} has been approved for the Cloudflare for Startups program.`,
      ``,
      `You have been approved for $${creditTier.toLocaleString()} in Cloudflare credits.`,
      ``,
      `Our team will follow up with next steps to get you started.`,
      ``,
      `Best,`,
      `Cloudflare for Startups Team`,
    ].join("\n")
  )
}

export function sendRejectionEmail(
  contactName: string,
  contactEmail: string,
  companyName: string
) {
  return sendEmail(
    contactEmail,
    "Update on your Cloudflare for Startups application",
    [
      `Hi ${contactName},`,
      ``,
      `Thank you for your interest in the Cloudflare for Startups program.`,
      ``,
      `After reviewing your application for ${companyName}, we are unable to approve it at this time. This could be due to eligibility requirements or the current volume of applications.`,
      ``,
      `We encourage you to reapply in the future as your startup grows.`,
      ``,
      `Best,`,
      `Cloudflare for Startups Team`,
    ].join("\n")
  )
}
