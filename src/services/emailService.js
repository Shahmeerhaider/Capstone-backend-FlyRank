// A confirmation email is a side effect, not the main path. It can
// fail -- FORCE_EMAIL_FAILURE=1 makes it throw on purpose, to prove the
// caller never lets that break the actual submission.

async function sendConfirmation(submission) {
  if (process.env.FORCE_EMAIL_FAILURE === "1") {
    throw new Error("simulated email provider outage");
  }
  console.log(`[email] confirmation queued for submission ${submission.id} on widget ${submission.widget_id}`);
  return true;
}

module.exports = { sendConfirmation };
