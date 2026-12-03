import { FaWhatsapp } from "react-icons/fa";
import { MdCall, MdMailOutline } from "react-icons/md";

/** wa.me wants the country code and digits only. */
export const whatsapp = (phone) => {
  const n = String(phone || "").replace(/\D/g, "");
  return `https://wa.me/${n.startsWith("01") ? `88${n}` : n}`;
};

/** Reach a person from their order or account with one tap. */
export default function Contact({ name, phone, email }) {
  const links = [
    phone && [`tel:${phone}`, "Call", MdCall],
    phone && [whatsapp(phone), "WhatsApp", FaWhatsapp],
    email && [`mailto:${email}`, "Email", MdMailOutline],
  ].filter(Boolean);
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-2">
      {links.map(([href, label, Icon]) => (
        <a key={label} href={href} aria-label={`${label} ${name || ""}`.trim()} {...(label === "WhatsApp" && { target: "_blank", rel: "noreferrer" })} className="btn-line px-3 text-sm">
          <Icon aria-hidden="true" className="text-xl" /> {label}
        </a>
      ))}
    </div>
  );
}
