import nodemailer from 'nodemailer';

/**
 * Configure Nodemailer transport with environment variables.
 * Default placeholders are provided in .env
 */
export function getMailTransporter() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER || 'support@perfumezone.uk';
  // Strip spaces if user provided Google App Password with spaces (e.g. "abcd efgh ijkl mnop")
  const rawPass = process.env.SMTP_PASS || '';
  const pass = rawPass.replace(/\s+/g, '');

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass
    },
    tls: {
      rejectUnauthorized: false
    }
  });
}

/**
 * Format currency symbol
 */
function getCurrencySymbol(code = 'GBP') {
  if (code === 'EUR') return '€';
  if (code === 'USD') return '$';
  return '£';
}

/**
 * Common luxury email header component
 */
function renderEmailHeader(subtitle = 'LONDON • SOUTHAMPTON • LUXURY ARABIAN PERFUMERY') {
  return `
    <!-- Top Gold Gradient Accent Line -->
    <div style="height: 4px; background: linear-gradient(90deg, #996515 0%, #d4af37 30%, #fceda6 50%, #d4af37 70%, #996515 100%);"></div>

    <!-- Luxury Dark Header -->
    <div style="background-color: #0f0f13; padding: 28px 24px; text-align: center; border-bottom: 1px solid #27272a;">
      <h1 style="color: #ffffff; margin: 0; font-size: 26px; letter-spacing: 3.5px; font-weight: 800; font-family: 'Times New Roman', serif, -apple-system;">
        PERFUME ZONE
      </h1>
      <p style="color: #d4af37; margin: 6px 0 0; font-size: 11.5px; letter-spacing: 2px; text-transform: uppercase; font-weight: 600;">
        ${subtitle}
      </p>
    </div>
  `;
}

/**
 * Common luxury email footer component
 */
function renderEmailFooter(notificationTarget, extraNote = '') {
  return `
    <div style="border-top: 1px solid #e4e4e7; margin-top: 32px; padding-top: 24px; font-size: 12px; color: #71717a; text-align: center; line-height: 1.6;">
      <p style="margin: 0 0 6px; font-weight: 600; color: #18181b;">
        Perfume Zone UK • Premium Arabian Fragrance Boutique
      </p>
      <p style="margin: 0 0 6px;">
        Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ
      </p>
      <p style="margin: 0 0 8px;">
        Concierge &amp; Support: <a href="mailto:support@perfumezone.uk" style="color: #b8860b; text-decoration: none; font-weight: 600;">support@perfumezone.uk</a>
      </p>
      ${extraNote ? `<p style="margin: 6px 0 0; font-size: 11px; color: #a1a1aa;">${extraNote}</p>` : ''}
      <p style="margin: 10px 0 0; font-size: 11px; color: #a1a1aa;">
        &copy; ${new Date().getFullYear()} Perfume Zone UK. All rights reserved.
      </p>
    </div>
  `;
}

/**
 * Send Order Placement notification email to store admin (support@perfumezone.uk)
 * and customer order confirmation copy.
 */
export async function sendOrderConfirmationEmail(order) {
  if (!order || !order.id) {
    console.warn('[Email] Invalid order passed to sendOrderConfirmationEmail');
    return { ok: false, error: 'Invalid order' };
  }

  const notificationTarget = process.env.NOTIFICATION_EMAIL || 'support@perfumezone.uk';
  const senderEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'support@perfumezone.uk';
  const customerEmail = order.email;
  const currencySymbol = getCurrencySymbol(order.currency);
  const totalFormatted = `${currencySymbol}${Number(order.total || 0).toFixed(2)}`;

  const paymentPlatformLabel =
    order.paymentPlatform ||
    (order.paymentMethod === 'googlepay' ? 'Google Pay (UK)' :
      order.paymentMethod === 'paypal' ? 'PayPal Express' :
        order.paymentMethod === 'klarna' ? 'Klarna (Pay in 3)' :
          order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Stripe / Credit & Debit Card');

  const itemsRowsHtml = (Array.isArray(order.items) ? order.items : [])
    .map(
      (item) => `
      <tr style="border-bottom: 1px solid #f4f4f5;">
        <td style="padding: 14px 12px; font-size: 14px; color: #18181b; vertical-align: top;">
          <strong style="font-size: 14.5px; color: #09090b;">${item.title || 'Luxury Perfume'}</strong>
          <div style="margin-top: 4px; font-size: 12px; color: #71717a;">
            <span style="display: inline-block; background: #faf5eb; color: #854d0e; padding: 2px 7px; border-radius: 4px; font-weight: 600; border: 1px solid #fef08a;">${item.brand || 'Perfume Zone'}</span>
            <span style="margin-left: 6px;">Size: ${item.size || '100ml'}</span>
          </div>
        </td>
        <td style="padding: 14px 12px; text-align: center; font-size: 14px; color: #18181b; vertical-align: middle;">
          <span style="display: inline-block; background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 12px; padding: 2px 8px; font-weight: 600;">
            ${item.qty || 1}
          </span>
        </td>
        <td style="padding: 14px 12px; text-align: right; font-size: 14px; color: #52525b; vertical-align: middle;">
          ${currencySymbol}${Number(item.price || 0).toFixed(2)}
        </td>
        <td style="padding: 14px 12px; text-align: right; font-size: 14.5px; font-weight: 700; color: #09090b; vertical-align: middle;">
          ${currencySymbol}${((Number(item.price || 0)) * (Number(item.qty || 1))).toFixed(2)}
        </td>
      </tr>
    `
    )
    .join('');

  const shippingAddr = order.shippingAddress || {};
  const formattedAddress = [
    shippingAddr.address,
    shippingAddr.apartment,
    shippingAddr.city,
    shippingAddr.postcode,
    shippingAddr.country || 'United Kingdom'
  ]
    .filter(Boolean)
    .join(', ');

  const htmlContent = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Order Confirmation #${order.id} — Perfume Zone UK</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04); border: 1px solid #e4e4e7;">
      
      <!-- Brand Header -->
      ${renderEmailHeader('ORDER CONFIRMATION &amp; DISPATCH NOTICE')}

      <!-- Notification Banner -->
      <div style="background: linear-gradient(180deg, #fdfbf7 0%, #faf5eb 100%); border-bottom: 1px solid #fef08a; padding: 22px 28px; text-align: center;">
        <div style="display: inline-block; background: rgba(212, 175, 55, 0.15); color: #854d0e; padding: 4px 14px; border-radius: 20px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 8px; border: 1px solid rgba(212, 175, 55, 0.3);">
          ✓ Order Confirmed
        </div>
        <h2 style="margin: 0; font-size: 22px; font-weight: 800; color: #18181b; letter-spacing: -0.02em;">
          Thank You For Your Order #${order.id}
        </h2>
        <p style="margin: 6px 0 0; font-size: 15px; color: #71717a;">
          Total: <strong style="color: #b8860b; font-size: 16px;">${totalFormatted}</strong> • Payment Method: <strong>${paymentPlatformLabel}</strong>
        </p>
      </div>

      <div style="padding: 28px;">
        <!-- Two Column Order & Payment Summary -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 12px 0; margin: 0 -12px 24px -12px;">
          <tr>
            <td style="width: 50%; vertical-align: top; padding: 0;">
              <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 16px;">
                <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #71717a; margin-bottom: 8px;">
                  📋 Order Information
                </div>
                <div style="font-size: 13.5px; line-height: 1.7; color: #27272a;">
                  <div><span style="color: #71717a;">Order ID:</span> <strong>#${order.id}</strong></div>
                  <div><span style="color: #71717a;">Status:</span> <span style="display: inline-block; background: #ecfdf5; color: #047857; font-weight: 700; padding: 1px 6px; border-radius: 4px; font-size: 11.5px;">${order.status || 'Confirmed'}</span></div>
                  <div><span style="color: #71717a;">Order Date:</span> ${new Date(order.createdAt || Date.now()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                  <div><span style="color: #71717a;">Currency:</span> ${order.currency || 'GBP'} (${currencySymbol})</div>
                </div>
              </div>
            </td>
            <td style="width: 50%; vertical-align: top; padding: 0;">
              <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 16px;">
                <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #71717a; margin-bottom: 8px;">
                  💳 Payment Details
                </div>
                <div style="font-size: 13.5px; line-height: 1.7; color: #27272a;">
                  <div><span style="color: #71717a;">Gateway:</span> <strong style="color: #0369a1;">${paymentPlatformLabel}</strong></div>
                  <div><span style="color: #71717a;">Payment Status:</span> <strong style="color: #059669;">Authorized &amp; Verified</strong></div>
                  <div><span style="color: #71717a;">Billing Name:</span> ${order.customerName || 'Customer'}</div>
                  <div><span style="color: #71717a;">Email:</span> ${order.email}</div>
                </div>
              </div>
            </td>
          </tr>
        </table>

        <!-- Delivery Address Box -->
        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-left: 4px solid #d4af37; border-radius: 8px; padding: 18px; margin-bottom: 28px;">
          <div style="font-size: 11.5px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #71717a; margin-bottom: 8px;">
            📦 Delivery &amp; Customer Details
          </div>
          <div style="font-size: 14px; line-height: 1.6; color: #27272a;">
            <div><strong>Recipient:</strong> ${order.customerName || 'Customer'}</div>
            <div><strong>Destination Address:</strong> ${formattedAddress || 'Standard Delivery Address'}</div>
            ${shippingAddr.phone ? `<div><strong>Phone:</strong> ${shippingAddr.phone}</div>` : ''}
            <div><strong>Courier / Service:</strong> <span style="background: #f4f4f5; padding: 2px 6px; border-radius: 4px; font-weight: 600;">${order.shippingMethod || 'Royal Mail Tracked 48'}</span></div>
          </div>
        </div>

        <!-- Line Items Table -->
        <div style="margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
          <h3 style="margin: 0; font-size: 16px; font-weight: 800; color: #09090b; letter-spacing: -0.01em;">
            Purchased Fragrance Items
          </h3>
          <span style="font-size: 12px; color: #71717a; font-weight: 600;">
            ${Array.isArray(order.items) ? order.items.length : 1} Product(s)
          </span>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden;">
          <thead>
            <tr style="background-color: #fafafa; border-bottom: 2px solid #e4e4e7; text-align: left; font-size: 11.5px; color: #71717a; text-transform: uppercase; letter-spacing: 0.5px;">
              <th style="padding: 12px;">Fragrance Item</th>
              <th style="padding: 12px; text-align: center;">Qty</th>
              <th style="padding: 12px; text-align: right;">Unit Price</th>
              <th style="padding: 12px; text-align: right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRowsHtml}
          </tbody>
        </table>

        <!-- Totals Breakdown Card -->
        <div style="max-width: 320px; margin-left: auto; background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 16px; margin-bottom: 28px;">
          <div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 13.5px; color: #52525b;">
            <span>Subtotal:</span>
            <span>${currencySymbol}${Number(order.subtotal || 0).toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 13.5px; color: #52525b;">
            <span>UK Shipping:</span>
            <span style="color: #047857; font-weight: 600;">
              ${Number(order.shippingCost || 0) === 0 ? 'FREE (Tracked)' : `${currencySymbol}${Number(order.shippingCost).toFixed(2)}`}
            </span>
          </div>
          ${Number(order.discount || 0) > 0
      ? `
          <div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 13.5px; color: #047857;">
            <span>Discount (${order.couponCode || 'PROMO'}):</span>
            <span>-${currencySymbol}${Number(order.discount).toFixed(2)}</span>
          </div>`
      : ''
    }
          <div style="display: flex; justify-content: space-between; padding: 10px 0 2px 0; font-size: 16.5px; font-weight: 800; color: #09090b; border-top: 2px solid #d4af37; margin-top: 8px;">
            <span>Grand Total:</span>
            <span style="color: #b8860b;">${totalFormatted}</span>
          </div>
        </div>

        <!-- Help & Tracking Box -->
        <div style="background: #fdfbf7; border: 1px solid #fef08a; border-radius: 8px; padding: 14px 18px; text-align: center; font-size: 13px; color: #713f12;">
          Questions about this order? Reply directly to this email or contact us at <a href="mailto:support@perfumezone.uk" style="color: #854d0e; font-weight: 700;">support@perfumezone.uk</a>.
        </div>

        <!-- Footer Notice -->
        ${renderEmailFooter(notificationTarget, `Order notification copy dispatched to ${notificationTarget}.`)}
      </div>
    </div>
  </body>
  </html>
  `;

  const recipients = [notificationTarget];
  if (customerEmail && !recipients.includes(customerEmail)) {
    recipients.push(customerEmail);
  }

  const mailOptions = {
    from: `"Perfume Zone UK" <${senderEmail}>`,
    to: recipients.join(', '),
    replyTo: 'support@perfumezone.uk',
    subject: `🛒 New Order #${order.id} Confirmed: ${totalFormatted} (${paymentPlatformLabel})`,
    html: htmlContent
  };

  try {
    const transporter = getMailTransporter();
    const info = await transporter.sendMail(mailOptions);
    console.log(`[Email] ✅ Order confirmation email successfully delivered to ${recipients.join(', ')} (Message ID: ${info.messageId})`);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[Email] ⚠️ SMTP dispatch notice: ${err.message}`);
    return { ok: false, error: err.message, simulated: true };
  }
}

/**
 * Send Contact Us Form inquiry notification to store owner (support@perfumezone.uk)
 * with direct Reply-To header and auto-confirmation copy to customer.
 */
export async function sendContactInquiryEmail(inquiry) {
  if (!inquiry || !inquiry.email || !inquiry.name) {
    console.warn('[Email] Invalid contact inquiry passed to sendContactInquiryEmail');
    return { ok: false, error: 'Invalid contact inquiry' };
  }

  const notificationTarget = process.env.NOTIFICATION_EMAIL || 'support@perfumezone.uk';
  const senderEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'support@perfumezone.uk';
  const dateFormatted = new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });

  const htmlContent = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Contact Inquiry: ${inquiry.subject || 'Customer Support'}</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04); border: 1px solid #e4e4e7;">
      
      <!-- Brand Header -->
      ${renderEmailHeader('CUSTOMER CONCIERGE &amp; INQUIRY DISPATCH')}

      <!-- Inquiry Banner -->
      <div style="background: linear-gradient(180deg, #fdfbf7 0%, #faf5eb 100%); border-bottom: 1px solid #fef08a; padding: 22px 28px; text-align: center;">
        <div style="display: inline-block; background: rgba(212, 175, 55, 0.15); color: #854d0e; padding: 4px 14px; border-radius: 20px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 8px; border: 1px solid rgba(212, 175, 55, 0.3);">
          💬 Support Inquiry
        </div>
        <h2 style="margin: 0; font-size: 22px; font-weight: 800; color: #18181b; letter-spacing: -0.02em;">
          New Message from ${inquiry.name}
        </h2>
        <p style="margin: 6px 0 0; font-size: 14.5px; color: #71717a;">
          Topic: <strong style="color: #b8860b;">${inquiry.subject || 'General Inquiry'}</strong>
        </p>
      </div>

      <div style="padding: 28px;">
        <!-- Sender Information Card -->
        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 18px; margin-bottom: 24px;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #71717a; margin-bottom: 10px;">
            👤 Customer Information
          </div>
          <table style="width: 100%; font-size: 14px; line-height: 1.7; color: #27272a;">
            <tr>
              <td style="width: 120px; color: #71717a;">Full Name:</td>
              <td><strong>${inquiry.name}</strong></td>
            </tr>
            <tr>
              <td style="color: #71717a;">Email Address:</td>
              <td><a href="mailto:${inquiry.email}" style="color: #0284c7; text-decoration: none; font-weight: 600;">${inquiry.email}</a></td>
            </tr>
            <tr>
              <td style="color: #71717a;">Telephone:</td>
              <td>${inquiry.phone || '<span style="color: #a1a1aa;">Not provided</span>'}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Date &amp; Time:</td>
              <td>${dateFormatted}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Category:</td>
              <td><span style="display: inline-block; background-color: #e0f2fe; color: #0369a1; padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 12px;">${inquiry.subject || 'General Inquiry'}</span></td>
            </tr>
          </table>
        </div>

        <!-- Message Body Card -->
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #374151; margin-bottom: 8px;">
          📝 Customer Message
        </div>
        <div style="background-color: #faf8f5; border: 1px solid #d8c7a6; border-left: 4px solid #d4af37; border-radius: 8px; padding: 20px; margin-bottom: 24px; font-size: 14.5px; line-height: 1.7; color: #18181b; white-space: pre-wrap;">
${inquiry.message}
        </div>

        <!-- Quick Reply Callout -->
        <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px 18px; font-size: 13.5px; color: #1e40af; line-height: 1.5;">
          💡 <strong>Direct Reply:</strong> Click "Reply" in your email software to contact <strong>${inquiry.name}</strong> (${inquiry.email}) immediately.
        </div>

        <!-- Footer Notice -->
        ${renderEmailFooter(notificationTarget, `Inquiry dispatched via Perfume Zone Live SMTP to ${notificationTarget}.`)}
      </div>
    </div>
  </body>
  </html>
  `;

  const mailOptions = {
    from: `"Perfume Zone Concierge" <${senderEmail}>`,
    to: notificationTarget,
    replyTo: inquiry.email,
    subject: `📩 New Contact Inquiry from ${inquiry.name}: ${inquiry.subject || 'Customer Support'}`,
    html: htmlContent
  };

  try {
    const transporter = getMailTransporter();
    const info = await transporter.sendMail(mailOptions);
    console.log(`[Email] ✅ Contact inquiry email successfully delivered to ${notificationTarget} (Message ID: ${info.messageId})`);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[Email] ⚠️ Contact form SMTP dispatch error: ${err.message}`);
    return { ok: false, error: err.message, simulated: true };
  }
}

/**
 * Send Newsletter Subscription notification to store owner (support@perfumezone.uk)
 * and welcome coupon code copy to the new subscriber.
 */
export async function sendNewsletterSubscriptionEmail(subscriber) {
  if (!subscriber || !subscriber.email) {
    console.warn('[Email] Invalid subscriber data passed to sendNewsletterSubscriptionEmail');
    return { ok: false, error: 'Invalid subscriber data' };
  }

  const notificationTarget = process.env.NOTIFICATION_EMAIL || 'support@perfumezone.uk';
  const senderEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'support@perfumezone.uk';
  const subscriberEmail = subscriber.email.trim().toLowerCase();
  const source = subscriber.source || 'footer';
  const dateFormatted = new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });

  // 1. Notification to Store Admin
  const adminHtml = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Newsletter Subscriber — Perfume Zone UK</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); border: 1px solid #e4e4e7;">
      
      ${renderEmailHeader('VIP CIRCLE &amp; MARKETING SUBSCRIBERS')}

      <div style="background: linear-gradient(180deg, #fdfbf7 0%, #faf5eb 100%); border-bottom: 1px solid #fef08a; padding: 22px 28px; text-align: center;">
        <span style="font-size: 18px; font-weight: 800; color: #854d0e;">✨ New VIP Subscriber Joined</span>
      </div>

      <div style="padding: 28px;">
        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
          <p style="margin: 0; font-size: 15px; line-height: 1.8;">
            <strong>Subscriber Email:</strong> <a href="mailto:${subscriberEmail}" style="color: #0284c7; font-weight: 700;">${subscriberEmail}</a><br/>
            <strong>Subscription Source:</strong> <span style="display: inline-block; background-color: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 12px;">${source.toUpperCase()}</span><br/>
            <strong>Joined Date:</strong> ${dateFormatted}<br/>
            <strong>Subscription Status:</strong> <span style="color: #059669; font-weight: 700;">Active / Subscribed</span>
          </p>
        </div>

        <p style="font-size: 13.5px; color: #52525b; margin: 0 0 16px; line-height: 1.6;">
          This customer has opted into the Perfume Zone Circle and can now receive VIP private promotional launches, limited edition attar drops, and exclusive seasonal sales.
        </p>

        ${renderEmailFooter(notificationTarget, `Delivered automatically to ${notificationTarget}.`)}
      </div>
    </div>
  </body>
  </html>
  `;

  // 2. Welcome Email to the Subscriber
  const subscriberWelcomeHtml = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to the Perfume Zone Circle ✨</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); border: 1px solid #e4e4e7;">
      
      ${renderEmailHeader('LUXURY ARABIAN FRAGRANCES UK')}

      <div style="padding: 36px 32px;">
        <h2 style="font-size: 24px; color: #09090b; margin: 0 0 14px; font-weight: 800; letter-spacing: -0.02em; text-align: center;">
          Welcome to the Perfume Zone Circle ✨
        </h2>
        <p style="font-size: 15px; line-height: 1.7; color: #52525b; margin: 0 0 24px; text-align: center;">
          Thank you for joining our inner fragrance circle! As a valued VIP member, you will receive exclusive private access to newly arrived Dubai extraits, rare Cambodian oud drops, and member-only promotions.
        </p>

        <!-- Luxury Promo Voucher Box -->
        <div style="background: linear-gradient(180deg, #fdfbf7 0%, #faf5eb 100%); border: 2px dashed #d4af37; border-radius: 10px; padding: 24px; text-align: center; margin-bottom: 28px;">
          <span style="font-size: 11.5px; font-weight: 800; color: #854d0e; letter-spacing: 1.5px; text-transform: uppercase;">
            YOUR EXCLUSIVE WELCOME GIFT
          </span>
          <div style="font-size: 32px; font-weight: 900; color: #18181b; letter-spacing: 3px; margin: 10px 0; font-family: monospace;">
            PERFUME10
          </div>
          <p style="font-size: 14px; color: #713f12; margin: 0; line-height: 1.5;">
            Enjoy <strong>10% OFF</strong> your first luxury fragrance purchase + <strong>Free UK Delivery</strong> on orders over £50.
          </p>
        </div>

        <!-- VIP Member Perks List -->
        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 18px 24px; margin-bottom: 28px;">
          <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #71717a; margin-bottom: 10px;">
            Member Privileges Included:
          </div>
          <ul style="margin: 0; padding-left: 20px; font-size: 13.5px; color: #3f3f46; line-height: 1.8;">
            <li>Priority access to limited edition perfume releases</li>
            <li>Direct concierge recommendations for bespoke scents</li>
            <li>Free tracked UK mainland shipping over £50</li>
            <li>VIP invitations to seasonal private sales</li>
          </ul>
        </div>

        <div style="text-align: center; margin-bottom: 28px;">
          <a href="https://perfumezone.uk/collections/all" style="display: inline-block; background-color: #111114; color: #ffffff; padding: 14px 34px; border-radius: 6px; font-weight: 700; text-decoration: none; font-size: 14.5px; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);">
            Explore Fragrance Library →
          </a>
        </div>

        ${renderEmailFooter(notificationTarget, 'You received this invitation because you subscribed at perfumezone.uk.')}
      </div>
    </div>
  </body>
  </html>
  `;

  try {
    const transporter = getMailTransporter();

    // 1. Send admin notification
    await transporter.sendMail({
      from: `"Perfume Zone VIP" <${senderEmail}>`,
      to: notificationTarget,
      replyTo: subscriberEmail,
      subject: `📬 New Newsletter Subscriber: ${subscriberEmail}`,
      html: adminHtml
    });

    // 2. Send subscriber welcome email
    transporter.sendMail({
      from: `"Perfume Zone UK" <${senderEmail}>`,
      to: subscriberEmail,
      replyTo: 'support@perfumezone.uk',
      subject: `✨ Welcome to the Perfume Zone Circle (10% Off Code: PERFUME10)`,
      html: subscriberWelcomeHtml
    }).catch((err) => {
      console.warn(`[Email] Notice sending welcome email to subscriber: ${err.message}`);
    });

    console.log(`[Email] ✅ Newsletter subscription notification dispatched to ${notificationTarget} for ${subscriberEmail}`);
    return { ok: true };
  } catch (err) {
    console.warn(`[Email] ⚠️ Newsletter SMTP dispatch notice: ${err.message}`);
    return { ok: false, error: err.message, simulated: true };
  }
}

/**
 * Send Wholesale / B2B Trade Application notification to store owner (support@perfumezone.uk)
 * with direct Reply-To header and confirmation copy to applicant.
 */
export async function sendWholesaleInquiryEmail(wholesale) {
  if (!wholesale || !wholesale.businessName || !wholesale.email) {
    console.warn('[Email] Invalid wholesale application data passed to sendWholesaleInquiryEmail');
    return { ok: false, error: 'Invalid wholesale application data' };
  }

  const notificationTarget = process.env.NOTIFICATION_EMAIL || 'support@perfumezone.uk';
  const senderEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'support@perfumezone.uk';
  const applicantEmail = wholesale.email.trim().toLowerCase();
  const dateFormatted = new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });

  const adminHtml = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New B2B Wholesale Application: ${wholesale.businessName}</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); border: 1px solid #e4e4e7;">
      
      ${renderEmailHeader('B2B &amp; TRADE DISTRIBUTION UK')}

      <div style="background: linear-gradient(180deg, #fdfbf7 0%, #faf5eb 100%); border-bottom: 1px solid #fef08a; padding: 22px 28px; text-align: center;">
        <span style="font-size: 18px; font-weight: 800; color: #854d0e;">💼 New Trade Account Application</span>
        <p style="margin: 4px 0 0; font-size: 14.5px; color: #713f12;">Business: <strong>${wholesale.businessName}</strong></p>
      </div>

      <div style="padding: 28px;">
        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 18px; margin-bottom: 22px;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #71717a; margin-bottom: 10px;">
            🏢 Business Credentials
          </div>
          <table style="width: 100%; font-size: 14px; line-height: 1.7; color: #27272a;">
            <tr>
              <td style="width: 160px; color: #71717a;">Company Name:</td>
              <td><strong>${wholesale.businessName}</strong></td>
            </tr>
            <tr>
              <td style="color: #71717a;">Contact Person:</td>
              <td>${wholesale.contactName || '<span style="color: #a1a1aa;">Not provided</span>'}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Business Email:</td>
              <td><a href="mailto:${applicantEmail}" style="color: #0284c7; text-decoration: none; font-weight: 600;">${applicantEmail}</a></td>
            </tr>
            <tr>
              <td style="color: #71717a;">Telephone:</td>
              <td>${wholesale.phone || '<span style="color: #a1a1aa;">Not provided</span>'}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Website:</td>
              <td>${wholesale.website ? `<a href="${wholesale.website}" target="_blank" style="color: #0284c7;">${wholesale.website}</a>` : '<span style="color: #a1a1aa;">Not provided</span>'}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Country:</td>
              <td>${wholesale.country || 'United Kingdom'}</td>
            </tr>
            <tr>
              <td style="color: #71717a;">Est. Order Value:</td>
              <td><span style="background: #f0fdf4; color: #166534; font-weight: 700; padding: 2px 8px; border-radius: 4px;">${wholesale.estimatedOrderValue || 'Not specified'}</span></td>
            </tr>
            <tr>
              <td style="color: #71717a;">Date Submitted:</td>
              <td>${dateFormatted}</td>
            </tr>
          </table>
        </div>

        ${wholesale.message ? `
        <div style="font-size: 11.5px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; color: #374151; margin-bottom: 8px;">
          Brands / Fragrances of Interest:
        </div>
        <div style="background-color: #faf8f5; border: 1px solid #d8c7a6; border-left: 4px solid #d4af37; border-radius: 8px; padding: 18px; margin-bottom: 22px; font-size: 14px; line-height: 1.6; color: #18181b; white-space: pre-wrap;">
${wholesale.message}
        </div>` : ''}

        <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px 18px; font-size: 13.5px; color: #1e40af; line-height: 1.5;">
          💡 <strong>Direct Reply:</strong> Click "Reply" to contact <strong>${wholesale.businessName}</strong> (${applicantEmail}) directly.
        </div>

        ${renderEmailFooter(notificationTarget, `Delivered to ${notificationTarget} via Perfume Zone Live SMTP.`)}
      </div>
    </div>
  </body>
  </html>
  `;

  // Applicant Confirmation Copy
  const applicantHtml = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Trade Application Received — Perfume Zone Wholesale UK</title>
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 32px 16px; color: #18181b; -webkit-font-smoothing: antialiased;">
    <div style="max-width: 680px; width: 100%; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); border: 1px solid #e4e4e7;">
      
      ${renderEmailHeader('B2B TRADE &amp; WHOLESALE DISTRIBUTION')}

      <div style="padding: 32px 28px;">
        <h2 style="font-size: 22px; color: #09090b; margin: 0 0 14px; font-weight: 800;">
          Trade Account Application Received
        </h2>
        <p style="font-size: 14.5px; line-height: 1.7; color: #52525b; margin: 0 0 16px;">
          Dear ${wholesale.contactName || wholesale.businessName},
        </p>
        <p style="font-size: 14.5px; line-height: 1.7; color: #52525b; margin: 0 0 16px;">
          Thank you for applying for a trade wholesale account with Perfume Zone UK. Our dedicated B2B trade account managers have received your credentials for <strong>${wholesale.businessName}</strong> and are currently reviewing your application.
        </p>
        <p style="font-size: 14.5px; line-height: 1.7; color: #52525b; margin: 0 0 22px;">
          You will receive our comprehensive wholesale catalog, brand tier pricing, and minimum order guidelines within 1–2 business days.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 16px; font-size: 13.5px; color: #27272a;">
          <strong>Direct Trade Concierge:</strong> <a href="mailto:support@perfumezone.uk" style="color: #b8860b; text-decoration: none;">support@perfumezone.uk</a> | Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ
        </div>

        ${renderEmailFooter(notificationTarget, 'This confirmation was sent automatically to acknowledge your trade application.')}
      </div>
    </div>
  </body>
  </html>
  `;

  try {
    const transporter = getMailTransporter();

    // 1. Send Admin Notification
    await transporter.sendMail({
      from: `"Perfume Zone B2B" <${senderEmail}>`,
      to: notificationTarget,
      replyTo: applicantEmail,
      subject: `💼 New B2B Wholesale Application: ${wholesale.businessName}`,
      html: adminHtml
    });

    // 2. Send Applicant Acknowledgment
    transporter.sendMail({
      from: `"Perfume Zone Wholesale" <${senderEmail}>`,
      to: applicantEmail,
      replyTo: 'support@perfumezone.uk',
      subject: `Trade Application Received — Perfume Zone Wholesale UK`,
      html: applicantHtml
    }).catch((err) => {
      console.warn(`[Email] Notice sending wholesale acknowledgment to applicant: ${err.message}`);
    });

    console.log(`[Email] ✅ Wholesale application notification dispatched to ${notificationTarget} for ${wholesale.businessName}`);
    return { ok: true };
  } catch (err) {
    console.warn(`[Email] ⚠️ Wholesale SMTP dispatch notice: ${err.message}`);
    return { ok: false, error: err.message, simulated: true };
  }
}
