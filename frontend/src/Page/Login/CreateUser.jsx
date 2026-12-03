import { useForm } from "react-hook-form";
import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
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

  const onSubmit = async (data) => {
    setLoader(true);
    const name = data?.name;
    const email = data?.email.toLowerCase();
    const password = data?.password;

    // Password validation
    if (password?.length < 6) {
      toast.error("Password must be at least 6 characters long.");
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
        toast.success("Account created successfully!");
        // Navigate to the intended location or default home page
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      toast.error(error.message);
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
        toast.success("Login Successfully!");
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      toast.error(error.message || "Unable to login with Google.");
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
        toast.success("Login Successfully!");
        navigate(location?.state?.from || "/");
      }
    } catch (error) {
      toast.error(error.message || "Unable to login with Facebook.");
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
        <Link to="/login" state={location?.state} className="font-semibold text-wine underline touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">Sign in</Link>
      </p>
    </AuthCard>
  );
};

export default CreateUser;
