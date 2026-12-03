import { FaFacebook } from "react-icons/fa";
import { Link } from "react-router-dom";
import InstallApp from "./InstallApp";

export default function Footer() {
  return (
    <footer className="bg-night pb-[calc(6rem+env(safe-area-inset-bottom))] pt-10 text-white/75 lg:pb-10">
      <div className="wrap grid gap-8 md:grid-cols-3">
        <div>
          <p className="font-display text-2xl font-extrabold uppercase text-white">All About <span className="text-coral">Craft BD</span></p>
          <p lang="bn" className="mt-2">বাংলাদেশের সর্বপ্রথম এবং সবচেয়ে জনপ্রিয় আর্ট রেজিন।</p>
        </div>
        <div className="space-y-2 touch:space-y-0">
          <p className="font-semibold text-white">Contact us</p>
          <p>Khilgaon, Dhaka, Bangladesh</p>
          <p><a className="inline-flex items-center hover:text-white hover:underline touch:min-h-11" href="tel:+8801332043604">+880 1332-043604</a></p>
          <p><a className="inline-flex items-center hover:text-white hover:underline touch:min-h-11" href="tel:+8801771503121">+880 1771-503121</a></p>
          <p><a className="inline-flex items-center hover:text-white hover:underline touch:min-h-11" href="mailto:allaboutcraftbd@gmail.com">allaboutcraftbd@gmail.com</a></p>
          <p><a className="inline-flex items-center gap-2 hover:text-white hover:underline touch:min-h-11" href="https://www.facebook.com/AllaboutcraftBD" target="_blank" rel="noreferrer"><FaFacebook /> Facebook</a></p>
        </div>
        <div className="space-y-3 touch:space-y-1">
          <Link to="/products" className="flex items-center hover:text-white hover:underline touch:min-h-11">All products</Link>
          <Link to="/dashboard" className="flex items-center hover:text-white hover:underline touch:min-h-11">My account</Link>
          <InstallApp />
        </div>
      </div>
      <p className="wrap mt-8 border-t border-white/10 pt-5 text-sm">© {new Date().getFullYear()} All About Craft BD</p>
    </footer>
  );
}
