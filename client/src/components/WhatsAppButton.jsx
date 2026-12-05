export default function WhatsAppButton() {
  const phone = '447897530518';
  const message = encodeURIComponent('Hello Perfume Zone UK, I would like some help with a fragrance.');
  const href = `https://wa.me/${phone}?text=${message}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-float"
      aria-label="Chat with Perfume Zone UK on WhatsApp (+44 7897 530518)"
      title="Chat on WhatsApp: +44 7897 530518"
    >
      <span className="whatsapp-float-tooltip">Chat on WhatsApp</span>
      <svg
        viewBox="0 0 32 32"
        width="28"
        height="28"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M16.004 2.667C8.64 2.667 2.671 8.636 2.671 16c0 2.348.613 4.642 1.778 6.663L2.56 29.55l7.049-1.849a13.277 13.277 0 0 0 6.395 1.632h.005c7.362 0 13.33-5.97 13.33-13.333 0-3.562-1.387-6.912-3.905-9.431a13.244 13.244 0 0 0-9.43-3.902zm7.766 18.898c-.329.926-1.926 1.771-2.668 1.883-.69.103-1.564.147-2.523-.158-.581-.184-1.326-.43-2.281-.842-4.015-1.734-6.637-5.776-6.837-6.043-.2-.266-1.631-2.17-1.631-4.14 0-1.97 1.031-2.938 1.397-3.338.366-.4.799-.5 1.066-.5.266 0 .533.003.766.014.246.012.576-.093.901.687.333.8 1.132 2.766 1.231 2.966.1.2.167.434.034.7-.133.267-.2.434-.4.667-.2.233-.42.52-.6.7-.2.2-.409.416-.176.816.233.4 1.037 1.71 2.226 2.77 1.529 1.364 2.818 1.787 3.218 1.987.4.2.633.167.866-.1.233-.267.999-1.167 1.266-1.567.266-.4.533-.333.899-.2.366.133 2.33 1.099 2.73 1.299.4.2.666.3.766.466.1.167.1.966-.229 1.893z" />
      </svg>
    </a>
  );
}
