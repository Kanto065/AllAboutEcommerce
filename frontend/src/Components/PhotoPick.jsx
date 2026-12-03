import { MdOutlinePhotoCamera } from "react-icons/md";

// A photo picker that always offers both ways: the gallery, and (on phones) straight to the camera.
// `children` is the face of the gallery button.
export default function PhotoPick({ onChange, children, className = "drop", multiple = true }) {
  return (
    <>
      <label className={className}>
        <input type="file" accept="image/*" multiple={multiple} className="sr-only" onChange={onChange} />
        {children}
      </label>
      <label className="drop hidden touch:flex">
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
        <MdOutlinePhotoCamera aria-hidden="true" className="text-xl" /> Take a photo
      </label>
    </>
  );
}
