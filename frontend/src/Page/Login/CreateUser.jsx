import { useForm } from "react-hook-form";
import { useEffect, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import AuthCard, { Social } from "../../Components/AuthCard";

const CreateUser = () => {
  const { register, handleSubmit } = useForm();
  const { createUser, updateUser, googleLogin, facebookLogin } = useAuth();
  const axiosPublic = useAxiosPublic();
  const [loader, setLoader] = useState(false);
  const navigate = useNavigate();
  const location = useLocation(); // Import useLocation to access `location`

  const State = location?.state;

  useEffect(() => {
    // Ensure State is used appropriately
    if (State) {
      console.log("State available:", State);
      // Perform any other necessary actions with State
    }
  }, [State]);

  const onSubmit = async (data) => {
    setLoader(true);
    const name = data?.name;
    const email = data?.email.toLowerCase();
    const password = data?.password;

    // Password validation
    if (password?.length < 6) {
      Swal.fire({
        title: "Warning!",
        text: "Password must be at least 6 characters long.",
        icon: "warning",
        confirmButtonText: "Ok",
      });
      setLoader(false);
      return;
    }

    try {
      await createUser(email, password);
      await updateUser(name);
      const role = "user";
      const User = { email, name, role, carts: [], wishlist: [] };

      // Post user data to your API
      const response = await axiosPublic.post("/users", User);
      if (response.data.insertedId || response.data.modifiedCount > 0) {
        Swal.fire({
          position: "top-end",
          title: "Success!",
          text: "Account created successfully!",
          icon: "success",
          showConfirmButton: false,
          timer: 1000,
        });
        // Navigate to the intended location or default home page
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: error.message,
        icon: "error",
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

      const response = await axiosPublic.post("/users", User);
      if (response.data.insertedId || response.data.modifiedCount > 0 || response?.status) {
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Login Successfully!",
          showConfirmButton: false,
          timer: 1500,
        });
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: error.message || "Unable to login with Google.",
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
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: error.message || "Unable to login with Facebook.",
        icon: "error",
        confirmButtonText: "Ok",
      });
    }
  };

  return (
    <AuthCard title="Create account" sub="It takes less than a minute.">
      <Social onGoogle={handleGoogleLogin} onFacebook={handleFacebookLogin} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <label className="block"><span className="label">Name</span>
          <input type="text" autoComplete="name" className="field" {...register("name", { required: true })} />
        </label>
        <label className="block"><span className="label">Email</span>
          <input type="email" autoComplete="email" className="field" {...register("email", { required: true })} />
        </label>
        <label className="block"><span className="label">Password</span>
          <input type="password" autoComplete="new-password" className="field" {...register("password", { required: true })} />
        </label>
        <button type="submit" className="btn-wine w-full disabled:opacity-50" disabled={loader}>{loader ? "Please wait..." : "Create account"}</button>
      </form>
      <p className="text-center">
        Already have an account?{" "}
        <Link to="/login" state={location?.state} className="font-semibold text-wine underline">Sign in</Link>
      </p>
    </AuthCard>
  );
};

export default CreateUser;
