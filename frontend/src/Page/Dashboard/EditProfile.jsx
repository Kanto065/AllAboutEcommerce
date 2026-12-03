import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import Swal from "sweetalert2";
import { PageHead } from "../../Components/ui";
import { api as axios } from "../../Hooks/useAxiosPublic";

const EditProfile = () => { 
    const [databaseUser, refetch] = useDatabaseUser();
    const [name, setName] = useState(databaseUser?.name || '');
    const [phone, setPhone] = useState(databaseUser?.phone || '');
    const [location, setLocation] = useState(databaseUser?.location || '');
    const [image, setImage] = useState(null);
    const [loader, setLoader] = useState(false);
    const axiosPublic = useAxiosPublic();
    const navigate = useNavigate();

    useEffect(() => {
        setName(databaseUser?.name || '');
        setPhone(databaseUser?.phone || '');
        setLocation(databaseUser?.location || '');
    }, [databaseUser]);

    const handleImageChange = (event) => {
        setImage(event.target.files[0]);
    };

    const uploadImage = async (file) => {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await axios.post("/upload", formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return response.data.url;
        } catch (error) {
            throw new Error('File upload failed');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoader(true);

        try {
            let imageUrl = databaseUser?.image;

            // Upload new image if selected
            if (image) {
                imageUrl = await uploadImage(image);
            }

            // Prepare updated user data
            const updatedUser = {
                name,
                phone,
                location,
                image: imageUrl,
            };

            // Update the user profile
            const response = await axiosPublic.patch(`/users/${databaseUser?._id}`, updatedUser);

            if (response?.data?.modifiedCount > 0) {
                Swal.fire({
                    icon: 'success',
                    title: 'Profile Updated Successfully',
                });
                refetch();
                navigate('/dashboard');
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Failed to update profile',
                });
            }
        } catch (error) {
            console.error('Error updating profile:', error);
            Swal.fire({
                icon: 'error',
                title: 'Failed to update profile',
            });
        } finally {
            setLoader(false);
        }
    };

    const text = [["Name", name, setName, "name", "text"], ["Mobile number", phone, setPhone, "tel", "tel"], ["Delivery address", location, setLocation, "street-address", "text"]];

    return (
        <>
            <PageHead title="Edit profile" sub="We use these to fill in checkout for you." />
            <form onSubmit={handleSubmit} className="card max-w-xl space-y-4 p-5">
                {text.map(([label, value, set, auto, type]) => (
                    <label key={label} className="block"><span className="label">{label}</span>
                        <input type={type} autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} className="field" required />
                    </label>
                ))}
                <label className="block"><span className="label">Profile photo</span>
                    <input type="file" accept="image/*" onChange={handleImageChange} className="field py-2 text-sm" />
                </label>
                <div className="flex gap-2">
                    <button type="submit" className="btn-wine disabled:opacity-50" disabled={loader}>{loader ? "Saving..." : "Save changes"}</button>
                    <button type="button" className="btn-line" onClick={() => navigate("/dashboard")}>Cancel</button>
                </div>
            </form>
        </>
    );
};

export default EditProfile;
