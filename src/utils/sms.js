const fetch = globalThis.fetch || require('node-fetch');

const twilioSend = async (to, body) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken  = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM;

  if (!accountSid || !authToken || !fromNumber) {
    console.warn('Twilio not configured. SMS skipped.');
    return;
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const params = new URLSearchParams({ From: fromNumber, To: to, Body: body });

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });

  const data = await resp.json();
  if (!resp.ok) throw new Error(data.message || `Twilio failed with status ${resp.status}`);
  console.log(`📱 SMS sent to ${to}`);
};

exports.sendSMS = async (to, body) => {
  if (!to) {
    console.warn('SMS skipped: no phone number provided.');
    return;
  }

  const provider = process.env.SMS_PROVIDER?.toLowerCase();

  if (!provider || provider !== 'twilio') {
    // No SMS provider configured — just log it, don't crash
    console.log(`📱 SMS to ${to}: ${body}`);
    return;
  }

  try {
    await twilioSend(to, body);
  } catch (err) {
    console.error(`❌ SMS failed to ${to}: ${err.message}`);
    // Don't throw — SMS failure should not crash the request
  }
};