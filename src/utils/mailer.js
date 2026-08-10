const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

exports.sendMail = async (to, subject, html) => {
  try {
    await transporter.sendMail({
      from: `"EXIT-EASE System" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
    console.log(`📧 Email sent to ${to}`);
    console.log('Sending email to:', to);
  }catch (err) {
  console.error('EMAIL ERROR:', err);
}
};