import React from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

export default function Reply({ reply }) {
    const { authorUsername, authorPhotoURL, content, createdAt } = reply;

    return (
        <div className="flex items-start gap-3">
            <Link to={`/profile/${authorUsername}`}>
                <img 
                    src={authorPhotoURL || `https://ui-avatars.com/api/?name=${authorUsername}&background=random`}
                    alt={`Foto de ${authorUsername}`}
                    className="w-8 h-8 rounded-full object-cover"
                />
            </Link>
            <div className="flex-1 bg-surface-2 rounded-lg px-4 py-2">
                <div className="flex items-baseline gap-2">
                    <Link to={`/profile/${authorUsername}`} className="font-bold text-sm text-fg hover:underline">
                        {authorUsername}
                    </Link>
                    <span className="text-xs text-muted">
                        {createdAt ? formatDistanceToNow(createdAt.toDate(), { addSuffix: true, locale: es }) : ''}
                    </span>
                </div>
                <p className="mt-1 text-sm text-fg whitespace-pre-wrap">{content}</p>
            </div>
        </div>
    );
}