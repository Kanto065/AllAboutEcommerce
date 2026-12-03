import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";

export default function Offers() {
  const axiosPublic = useAxiosPublic();
  const [presentOffer, setPresentOffer] = useState([]);
  const [updateOffer, setUpdateOffer] = useState("");
  const [change, setChange] = useState(false);

  useEffect(() => {
    axiosPublic.get(`/offertag`).then((data) => {
      setPresentOffer(data?.data);
      setUpdateOffer(data?.data?.[0]?.offer || "");
    });
    setChange(false);
  }, [axiosPublic, change]);

  const handleUpdate = async (id) => {
    if (!(await ask({ title: "Update the shop notice?", ok: "Yes, update it" }))) return;
    try {
      const res = await axiosPublic.patch(`/offertag/${id}`, { updateOffer });
      if (res.data?.modifiedCount > 0) {
        toast.success("Notice updated");
        setChange(true);
      }
    } catch (err) {
      failed(err, "The notice was not updated.");
    }
  };

  return presentOffer?.map((offer) => (
    <section key={offer?._id} className="card space-y-3 p-4 md:p-5">
      <label className="block"><span className="label">Shop notice</span>
        <textarea rows={3} value={updateOffer} onChange={(e) => setUpdateOffer(e.target.value)} className="field py-2" placeholder="Shown in the ticker under the menu" />
      </label>
      <button type="button" onClick={() => handleUpdate(offer?._id)} className="btn-wine">Update notice</button>
    </section>
  ));
}
