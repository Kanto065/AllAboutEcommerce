import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination, Autoplay } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import useBanners from "../../Hooks/useAllBanners";
import useAxiosPublic from "../../Hooks/useAxiosPublic";

export default function Hero() {
  const axiosPublic = useAxiosPublic();
  const [banners] = useBanners();
  const [offer, setOffer] = useState("");

  useEffect(() => {
    axiosPublic.get(`/offertag`).then((res) => setOffer(res?.data?.[0]?.offer || ""));
  }, [axiosPublic]);

  return (
    <section className="wrap pt-3 md:pt-5">
      {offer && (
        <p className="mb-3 rounded-2xl bg-coral-tint px-4 py-2 text-center text-sm font-medium text-wine md:text-base">
          {offer}
        </p>
      )}
      <div className="aspect-[1.86/1] md:aspect-[2.3/1] overflow-hidden rounded-2xl bg-resin-tint shadow-card md:rounded-3xl">
        <Swiper
          slidesPerView={1}
          pagination={{ clickable: true }}
          autoplay={{ delay: 4000, disableOnInteraction: false }}
          modules={[Pagination, Autoplay]}
          className="h-full"
        >
          {banners?.map((banner) => (
            <SwiperSlide key={banner?._id}>
              <div className="relative h-full">
                <img className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" src={banner?.image} alt="" aria-hidden="true" />
                <img className="relative h-full w-full object-contain" src={banner?.image} alt="All About Craft BD offer" />
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
      <div className="mt-5 flex flex-col gap-4 md:mt-8 md:flex-row md:items-end md:justify-between">
        <h1 lang="bn" className="max-w-2xl text-3xl font-extrabold leading-tight md:text-5xl">
          বাংলাদেশের সর্বপ্রথম <span className="text-wine">আর্ট এন্ড ক্রাফট</span> ইপোক্সি রেজিন
        </h1>
        <div className="flex gap-3">
          <Link to="/products" className="btn-wine flex-1 md:flex-none">Shop all products</Link>
          <a href="https://m.me/AllaboutcraftBD" target="_blank" rel="noreferrer" className="btn-line flex-1 md:flex-none">
            Message us
          </a>
        </div>
      </div>
    </section>
  );
}
