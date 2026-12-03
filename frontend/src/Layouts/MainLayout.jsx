import { Outlet } from "react-router-dom";
import Navbar from "../Components/Common/Navbar";
import NoticeTicker from "../Components/Common/NoticeTicker";
import Footer from "../Components/Common/Footer";
import ScrollToTop from "../Hooks/ScrollToTop";
import InAppBrowserRedirect from "../Components/Common/InAppBrowserRedirect";
import { FloatingInstall } from "../Components/Common/InstallApp";
import useManager from "../Hooks/useManager";

export default function MainLayout() {
    const { manager } = useManager();
    return (
        <div className="">
            <ScrollToTop />
            <Navbar />
            {!manager && <NoticeTicker />}
            <Outlet />
            {!manager && <Footer />}
            <InAppBrowserRedirect />
            {!manager && <FloatingInstall />}
        </div>
    )
}
