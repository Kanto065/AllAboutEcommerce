import { useQuery } from "@tanstack/react-query";
import useAxiosPublic from "./useAxiosPublic";
import useAuth from "./useAuth";

const useCart = () => {
    const axiosPublic = useAxiosPublic();
    const {user} = useAuth();
    const {refetch, data: cart = [], isPending, isError} = useQuery({
        queryKey: ["cart"],
        queryFn: async () =>{
            const res = await axiosPublic.get("/cart", { params: { email: user?.email } })
            return res.data;
        }
    })
    return [cart, refetch, { loading: isPending, error: isError && !cart.length }];
};

export default useCart;