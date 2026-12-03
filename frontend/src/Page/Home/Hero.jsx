import { Link } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination, Autoplay } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import useBanners from "../../Hooks/useAllBanners";

export default function Hero() {
  const [banners] = useBanners();
  return (
    <section className="wrap pt-3 md:pt-5">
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
        <div className="flex gap-3 md:shrink-0">
          <Link to="/products" className="btn-wine flex-auto whitespace-nowrap px-3 md:flex-none md:px-5">Shop all products</Link>
          <a href="https://m.me/AllaboutcraftBD" target="_blank" rel="noreferrer" className="btn-line flex-1 whitespace-nowrap px-3 md:flex-none md:px-5">
            Message us
          </a>
        </div>
      </div>
    </section>
  );
}
