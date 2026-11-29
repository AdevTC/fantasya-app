import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { db, storage } from '../config/firebase';
import Avatar from '../components/Avatar';
import LoadingSpinner from '../components/LoadingSpinner';
import { Save, Camera, Trash2, ArrowLeft } from '../components/icons';
import { usePageTitle } from '../hooks/usePageTitle';

const BIO_MAX = 150;

export default function EditProfilePage() {
    usePageTitle('Editar perfil');
    const { user, profile } = useAuth();
    const navigate = useNavigate();
    const [bio, setBio] = useState('');
    const [pendingImage, setPendingImage] = useState(null);
    const [pendingPreview, setPendingPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const initialised = useRef(false);

    // Rellena el formulario una sola vez: si el perfil cambia mientras escribes, no se pisa.
    useEffect(() => {
        if (profile && !initialised.current) {
            initialised.current = true;
            setBio(profile.bio || '');
        }
    }, [profile]);

    useEffect(() => () => { if (pendingPreview) URL.revokeObjectURL(pendingPreview); }, [pendingPreview]);

    if (!profile) return <LoadingSpinner text="Cargando perfil..." />;

    const shownPhoto = pendingPreview || profile.photoURL || null;

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error('Elige una imagen.');
            return;
        }
        setPendingImage(file);
        setPendingPreview(URL.createObjectURL(file));
    };

    const handleRemoveImage = async () => {
        // Si la foto aún no se ha subido, basta con descartarla.
        if (pendingImage) {
            setPendingImage(null);
            setPendingPreview(null);
            return;
        }
        if (!window.confirm('¿Quitar tu foto de perfil?')) return;
        setLoading(true);
        const loadingToast = toast.loading('Quitando foto...');
        try {
            await deleteObject(ref(storage, `profile-pictures/${user.uid}`)).catch((error) => {
                if (error.code !== 'storage/object-not-found') throw error;
            });
            await updateDoc(doc(db, 'users', user.uid), { photoURL: null });
            toast.success('Foto quitada', { id: loadingToast });
        } catch (error) {
            console.error('Error al quitar la foto:', error);
            toast.error('No se pudo quitar la foto.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    const handleProfileUpdate = async (e) => {
        e.preventDefault();
        if (bio.length > BIO_MAX) {
            toast.error(`La biografía admite ${BIO_MAX} caracteres como máximo.`);
            return;
        }
        setLoading(true);
        const loadingToast = toast.loading('Guardando...');
        try {
            let photoURL = profile.photoURL || null;
            if (pendingImage) {
                const imageRef = ref(storage, `profile-pictures/${user.uid}`);
                await uploadBytes(imageRef, pendingImage);
                photoURL = await getDownloadURL(imageRef);
            }
            await updateDoc(doc(db, 'users', user.uid), { bio: bio.trim(), photoURL });
            toast.success('Perfil guardado', { id: loadingToast });
            navigate(`/profile/${profile.username}`);
        } catch (error) {
            console.error('Error al guardar el perfil:', error);
            toast.error('No se pudo guardar el perfil.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <div className="flex items-center gap-2">
                <Link to={`/profile/${profile.username}`} className="icon-btn -ml-2" aria-label="Volver al perfil"><ArrowLeft size={22} /></Link>
                <h1 className="heading text-3xl md:text-4xl">Editar perfil</h1>
            </div>

            <form onSubmit={handleProfileUpdate} className="card p-5 sm:p-6 space-y-6">
                <fieldset disabled={loading} className="space-y-6 min-w-0 border-0 p-0 m-0">
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Avatar src={shownPhoto} name={profile.username} size="xl" />
                            <label htmlFor="profileImageInput" className="absolute -bottom-1 -right-1 grid place-items-center w-9 h-9 rounded-full bg-brand text-white cursor-pointer border-2 border-surface hover:bg-brand-700" title="Cambiar foto">
                                <Camera size={18} />
                                <span className="sr-only">Cambiar foto</span>
                            </label>
                            <input id="profileImageInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleImageChange} className="sr-only" />
                        </div>
                        <div className="min-w-0">
                            <p className="heading text-2xl truncate">{profile.username}</p>
                            <p className="text-sm text-muted">El nombre de usuario no se puede cambiar.</p>
                            {shownPhoto && (
                                <button type="button" onClick={handleRemoveImage} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-down hover:underline">
                                    <Trash2 size={14} /> {pendingImage ? 'Descartar foto nueva' : 'Quitar foto'}
                                </button>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="label" htmlFor="profile-bio">Biografía</label>
                        <textarea
                            id="profile-bio"
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            className="input h-28 resize-none"
                            placeholder="Tu equipo, tu jugador fetiche, tu peor fichaje…"
                            maxLength={BIO_MAX}
                        />
                        <p className="text-right text-xs text-muted mt-1 num">{bio.length}/{BIO_MAX}</p>
                    </div>

                    <div className="flex justify-end gap-2">
                        <Link to={`/profile/${profile.username}`} className="btn-secondary">Cancelar</Link>
                        <button type="submit" className="btn-primary"><Save size={18} /> {loading ? 'Guardando...' : 'Guardar'}</button>
                    </div>
                </fieldset>
            </form>
        </div>
    );
}
