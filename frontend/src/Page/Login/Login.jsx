import { useForm } from "react-hook-form";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import AuthCard, { Social } from "../../Components/AuthCard";

const Login = () => {
  const { register, handleSubmit } = useForm();
  const { user, userLogin, setUserLocation, googleLogin, facebookLogin } =
    useAuth();
  const axiosPublic = useAxiosPublic();
  const [loader, setLoader] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const State = location?.state;
  useEffect(() => {
    // Only set user location if State is available
    //dummy 
    if (State) {
      setUserLocation(State);
    }
  }, [State, setUserLocation]);

  
  const onSubmit = async (data) => {
    setLoader(true);
    const email = data.email.toLowerCase();
    const password = data.password;

    try {
      await userLogin(email, password);
      const role = "user";
      const name = user?.displayName;
      const DatabaseUser = { name, email, role, carts: [], wishlist: [] };

      const response = await axiosPublic.post("/users", DatabaseUser);
      if (response.data.insertedId || response?.status) {
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Login Successfully!",
          showConfirmButton: false,
          timer: 1500,
        });
        // Navigate to the intended location or default home page
        if (State) {
          navigate(State?.from);
        } else {
          navigate("/");
        }
      }
    } catch (error) {
      Swal.fire({
        title: "Warning!",
        text: error.message,
        icon: "warning",
        confirmButtonText: "Ok",
      });
    } finally {
      setLoader(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const { user } = await googleLogin();
      const email = user?.email;
      const image = user?.photoURL;
      const name = user?.displayName;
      const role = "user";
      const User = { email, image, name, role, carts: [], wishlist: [] };

      // Post user data to your API
      const response = await axiosPublic.post("/users", User);
      if (response.data.insertedId || response?.status) {
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Login Successfully!",
          showConfirmButton: false,
          timer: 1500,
        });
        // Navigate to the intended location or default home page
        if (State) {
          navigate(State?.from);
        } else {
          navigate("/");
        }
      }
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: `An error occurred: ${
          error.message || "Unable to login with Google."
        }`,
        icon: "error",
        confirmButtonText: "Ok",
      });
    }
  };

  const handleFacebookLogin = async () => {
    try {
      const { user } = await facebookLogin();
      const email = user?.email;
      const image = user?.photoURL;
      const name = user?.displayName;
      const role = "user";
      const User = { email, image, name, role, carts: [], wishlist: [] };

      const response = await axiosPublic.post("/users", User);
      if (response.data.insertedId || response?.status) {
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Login Successfully!",
          showConfirmButton: false,
          timer: 1500,
        });
        if (State) {
          navigate(State?.from);
        } else {
          navigate("/");
        }
      }
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: `An error occurred: ${
          error.message || "Unable to login with Facebook."
        }`,
        icon: "error",
        confirmButtonText: "Ok",
      });
    }
  };

  return (
    <AuthCard title="Sign in" sub="See your cart, orders and wishlist.">
      <Social onGoogle={handleGoogleLogin} onFacebook={handleFacebookLogin} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <label className="block"><span className="label">Email</span>
          <input type="email" autoComplete="email" className="field" {...register("email", { required: true })} />
        </label>
        <label className="block"><span className="label">Password</span>
          <input type="password" autoComplete="current-password" className="field" {...register("password", { required: true })} />
        </label>
        <p className="text-right text-sm"><Link to="/forget" className="font-semibold text-wine underline">Forgot password?</Link></p>
        <button type="submit" className="btn-wine w-full disabled:opacity-50" disabled={loader}>{loader ? "Please wait..." : "Sign in"}</button>
      </form>
      <p className="text-center">
        New here?{" "}
        <Link to="/signup" state={location?.state} className="font-semibold text-wine underline">Create an account</Link>
      </p>
    </AuthCard>
  );
};

export default Login;
