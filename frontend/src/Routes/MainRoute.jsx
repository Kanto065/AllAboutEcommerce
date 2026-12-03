import { Navigate } from "react-router-dom";
import { createBrowserRouter } from "react-router-dom";
import MainLayout from "../Layouts/MainLayout"
import Home from "../Page/Home/Home";
import Products from "../Page/Products/Products";
import ProductDetails from "../Page/ProductDetails/ProductDetails";
import PrivateRoute from "./PrivateRoute";
import Dashboard from "../Layouts/Dashboard";
import Profile from "../Page/Dashboard/Profile";
import EditProfile from "../Page/Dashboard/EditProfile";
import Cart from "../Page/Cart/Cart";
import Purchase from "../Page/Dashboard/User/Purchase";
import Login from "../Page/Login/Login";
import CreateUser from "../Page/Login/CreateUser";
import ForgotPass from "../Page/Login/ForgotPass";
import NotFound from "../Page/NotFound";
import Wish from "../Page/Dashboard/User/Wish";

// Downloaded only when opened, so shoppers never fetch the admin screens.
const page = (load) => async () => ({ Component: (await load()).default });
const categories = (level) => async () => {
  const { default: Categories } = await import("../Page/Dashboard/Admin/Categories");
  return { element: <Categories key={level} level={level} /> };
};

const router = createBrowserRouter([
  {
    path: "/",
    element: <MainLayout></MainLayout>,
    errorElement: <NotFound />,
    children: [
      { path: "*", element: <NotFound /> },
      {
        path: '/',
        element: <Home />
      },
      {
        path: '/products',
        element: <Products />
      },
      {
        path: '/products/:name',
        element: <ProductDetails />
      },
      // the cart stands on its own, without the account menu beside it
      {
        path: '/dashboard/cart',
        element: <PrivateRoute><Cart /></PrivateRoute>,
      },
      {
        path: '/dashboard',
        element: <PrivateRoute><Dashboard /></PrivateRoute> ,
        children: [
          {
            path:"/dashboard",
            element: <Profile />
          },
          {
            path:"/dashboard/editprofile",
            element: <EditProfile />
          },
          {
            path:"/dashboard/purchase",
            element: <Purchase />
          },
          {
            path:"/dashboard/wishlist",
            element: <Wish />
          },
          {
            path: '/dashboard/Admin',
            children: [
              {
                index: true,
                lazy: page(() => import("../Page/Dashboard/Admin/Overview"))
              },
              {
                path: '/dashboard/Admin/orders',
                lazy: page(() => import("../Page/Dashboard/Admin/OrderedProduct"))
              },
              {
                path: '/dashboard/Admin/sold',
                element: <Navigate to="/dashboard/Admin/orders" replace />
              },
              {
                path: '/dashboard/Admin/allProducts',
                lazy: page(() => import("../Page/Dashboard/Admin/AllProduct"))
              },
              {
                path: '/dashboard/Admin/allProducts/group/new',
                lazy: page(() => import("../Page/Dashboard/Admin/ProductEditor"))
              },
              {
                path: '/dashboard/Admin/allProducts/group/:groupId',
                lazy: page(() => import("../Page/Dashboard/Admin/ProductEditor"))
              },
              {
                path: '/dashboard/Admin/allProducts/new',
                lazy: page(() => import("../Page/Dashboard/Admin/ProductForm"))
              },
              {
                path: '/dashboard/Admin/allProducts/:pname',
                lazy: page(() => import("../Page/Dashboard/Admin/ProductForm"))
              },
              {
                path: '/dashboard/Admin/allTopSells',
                lazy: page(() => import("../Page/Dashboard/Admin/AllTopSells"))
              },
              {
                path: '/dashboard/Admin/allBanners',
                lazy: page(() => import("../Page/Dashboard/Admin/Banners"))
              },
              {
                path: '/dashboard/Admin/allcategories',
                lazy: categories("category")
              },
              {
                path: '/dashboard/Admin/allmaincategories',
                lazy: categories("main")
              },
              {
                path: '/dashboard/Admin/allsubcategories',
                lazy: categories("sub")
              },
              {
                path: '/dashboard/Admin/allusers',
                lazy: page(() => import("../Page/Dashboard/Admin/AllUsers"))
              }
            ]
          }
        ]
      },

      {
        path: '/login',
        element: <Login />
      },
      {
        path: '/signup',
        element: <CreateUser />
      },
      {
        path: '/forget',
        element: <ForgotPass />
      },
    ]

  }
]);
export default router;