import { IoMdAdd } from "react-icons/io";
import Swal from "sweetalert2";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import { useLocation, useNavigate } from "react-router-dom";
import useCart from "../../Hooks/useCart";

export default function Cart({ id }) {
    const { user } = useAuth();
    const axiosPublic = useAxiosPublic();
    const [databaseUser,] = useDatabaseUser();
    const [, refetch] = useCart();
    const navigate = useNavigate();
    const location = useLocation()?.pathname;

    const handleCart = async () => {
        if (!user) {
            // Redirect the user to login using navigate
            navigate("/login", { state: { from: location } });
            return;
        }

        const cart = {
            email: databaseUser?.email,
            productId: id,
            quantity: 1,
            code: "CODE1"
        };

        try {
            const response = await axiosPublic.post(`/cart`, cart);
            if (response?.data?.insertedId) {
                refetch();
                Swal.fire({
                    icon: 'success',
                    title: 'Product added to cart successfully',
                    timer: 1500,
                    showConfirmButton: false
                });
            } else if (response?.data?.status) {
                // Product already in cart - quantity was increased
                refetch();
                Swal.fire({
                    icon: 'success',
                    title: 'Cart quantity increased',
                    timer: 1500,
                    showConfirmButton: false
                });
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Failed to add product to cart',
                });
            }
        } catch (err) {
            // Handle stock error (400 status code)
            if (err.response?.status === 400 && err.response?.data?.error) {
                Swal.fire({
                    icon: 'warning',
                    text: err.response.data.error,
                    confirmButtonColor: '#7d2249'
                });
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Error adding product to cart',
                });
            }
        }
    };
    return (
        <button type="button" onClick={handleCart} aria-label="Add to cart" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wine text-2xl text-white transition hover:bg-wine-dark active:scale-90">
            <IoMdAdd />
        </button>
    )
}
