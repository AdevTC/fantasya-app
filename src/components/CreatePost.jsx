import React, { useEffect, useRef, useState } from 'react';
import {
    deleteObject,
    ref,
    uploadBytes,
} from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
import { storage } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { createPost } from '../services/content-api';
import {
    createPostAttempt,
    isSamePostAttempt,
    revokeBlobUrl,
    shouldDiscardPostUpload,
} from '../services/content-client-helpers';
import toast from 'react-hot-toast';
import { Image as ImageIcon, X, Tag } from './icons';
import Avatar from './Avatar';

export default function CreatePost({ onCreated, autoFocus = false }) {
    const { user, profile } = useAuth();
    const [content, setContent] = useState('');
    const [image, setImage] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [tags, setTags] = useState([]);
    const [currentTag, setCurrentTag] = useState('');
    const operationIdRef = useRef(null);
    const pendingAttemptRef = useRef(null);
    const submissionInFlightRef = useRef(false);

    useEffect(() => () => revokeBlobUrl(imagePreview), [imagePreview]);

    const handleImageChange = (e) => {
        if (e.target.files[0]) {
            setImage(e.target.files[0]);
            setImagePreview(URL.createObjectURL(e.target.files[0]));
        }
    };

    const handleTagInput = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            const newTag = currentTag.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            if (newTag && !tags.includes(newTag) && tags.length < 5) {
                setTags([...tags, newTag]);
            }
            setCurrentTag('');
        }
    };

    const removeTag = (tagToRemove) => {
        setTags(tags.filter(tag => tag !== tagToRemove));
    };

    const handleCreatePost = async (e) => {
        e.preventDefault();
        if (submissionInFlightRef.current) return;
        if (content.trim().length < 1 && !image) {
            toast.error('La publicación debe tener texto o una imagen.');
            return;
        }
        if (!user || !profile) {
            toast.error('Inicia sesión para publicar.');
            return;
        }
        const fingerprint = JSON.stringify({
            content: content.trim(),
            image: image ? [image.name, image.size, image.type, image.lastModified] : null,
            tags,
        });
        const previousAttempt = pendingAttemptRef.current;
        const sameAttempt = isSamePostAttempt(previousAttempt, {
            fingerprint,
            image,
            uid: user.uid,
        });
        submissionInFlightRef.current = true;
        setLoading(true);
        const loadingToast = toast.loading('Publicando...');

        try {
            if (!sameAttempt) {
                if (shouldDiscardPostUpload(previousAttempt)) {
                    try {
                        await deleteObject(ref(storage, previousAttempt.uploadPath));
                    } catch (cleanupError) {
                        if (cleanupError?.code !== 'storage/object-not-found') {
                            console.error('Error al limpiar la imagen anterior:', cleanupError);
                            toast.error(
                                'No se pudo preparar el nuevo intento. Vuelve a intentarlo.',
                                { id: loadingToast },
                            );
                            return;
                        }
                    }
                }
                operationIdRef.current = uuidv4();
                pendingAttemptRef.current = createPostAttempt({
                    fingerprint,
                    image,
                    operationId: operationIdRef.current,
                    uid: user.uid,
                });
            }
            operationIdRef.current = pendingAttemptRef.current.operationId;
            let payload = pendingAttemptRef.current?.payload;
            if (!payload) {
                if (image) {
                    const imageRef = ref(storage, pendingAttemptRef.current.uploadPath);
                    await uploadBytes(imageRef, image);
                }
                payload = {
                    content: content.trim(),
                    hasImage: Boolean(image),
                    tags: [...tags],
                };
                pendingAttemptRef.current.payload = payload;
            }

            pendingAttemptRef.current.callableStarted = true;
            await createPost({
                operationId: operationIdRef.current,
                ...payload,
            });
            operationIdRef.current = null;
            pendingAttemptRef.current = null;
            setContent('');
            setImage(null);
            setImagePreview(null);
            setTags([]);
            setCurrentTag('');
            toast.success('Publicado', { id: loadingToast });
            onCreated?.();
        } catch (error) {
            console.error("Error al crear el post:", error);
            toast.error('No se pudo crear la publicación.', { id: loadingToast });
        } finally {
            submissionInFlightRef.current = false;
            setLoading(false);
        }
    };

    const clearImage = () => {
        setImage(null);
        setImagePreview(null);
    };

    if (!user || !profile) return null;

    return (
        <form onSubmit={handleCreatePost} className="card p-4 sm:p-5">
            <fieldset disabled={loading} className="min-w-0 border-0 p-0 m-0 disabled:pointer-events-none">
                <div className="flex items-start gap-3">
                    <Avatar src={profile.photoURL} name={profile.username} size="md" className="hidden sm:inline-flex" />
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        className="flex-1 min-h-[4.5rem] p-0 pt-2 text-base bg-transparent border-0 focus:ring-0 resize-none text-fg placeholder:text-subtle"
                        placeholder="¿Qué se cuece en tu liga?"
                        aria-label="Texto de la publicación"
                        maxLength={280}
                        autoFocus={autoFocus}
                    />
                </div>

                {imagePreview && (
                    <div className="mt-3 relative w-fit sm:ml-[3.25rem]">
                        <img src={imagePreview} alt="Vista previa" className="rounded-xl max-h-72 w-auto border" />
                        <button type="button" onClick={clearImage} className="absolute top-2 right-2 grid place-items-center w-8 h-8 rounded-full bg-black/60 text-white hover:bg-black/80" aria-label="Quitar imagen">
                            <X size={16} />
                        </button>
                    </div>
                )}

                {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 sm:ml-[3.25rem]">
                        {tags.map((tag) => (
                            <span key={tag} className="pill pill-brand">
                                #{tag}
                                <button type="button" onClick={() => removeTag(tag)} aria-label={`Quitar #${tag}`} className="-mr-1 hover:opacity-70"><X size={12} /></button>
                            </span>
                        ))}
                    </div>
                )}

                <div className="mt-3 pt-3 border-t flex flex-wrap items-center gap-2 sm:ml-[3.25rem]">
                    <label htmlFor="imageUpload" className="icon-btn cursor-pointer" title="Añadir imagen" aria-label="Añadir imagen">
                        <ImageIcon size={20} />
                    </label>
                    <input id="imageUpload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleImageChange} className="sr-only" />
                    <div className="relative flex-1 min-w-[9rem]">
                        <Tag size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
                        <input
                            type="text"
                            value={currentTag}
                            onChange={(e) => setCurrentTag(e.target.value)}
                            onKeyDown={handleTagInput}
                            maxLength={32}
                            className="input !py-1.5 !pl-8 text-sm"
                            placeholder={tags.length >= 5 ? 'Máximo 5 etiquetas' : 'Etiqueta + espacio'}
                            aria-label="Añadir etiqueta"
                            disabled={tags.length >= 5}
                        />
                    </div>
                    <span className={`text-xs num ${content.length > 260 ? 'text-down' : 'text-muted'}`}>{content.length}/280</span>
                    <button type="submit" disabled={loading || (!content.trim() && !image)} className="btn-primary !py-2">
                        {loading ? 'Publicando...' : 'Publicar'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
