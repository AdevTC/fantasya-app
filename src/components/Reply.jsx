import React from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import Avatar from './Avatar';

export default function Reply({ reply }) {
    const { authorUsername, authorPhotoURL, content, createdAt } = reply;
    return (
        <div className="flex items-start gap-2">
            <Link to={`/profile/${authorUsername}`} aria-label={`Perfil de ${authorUsername}`}>
                <Avatar src={authorPhotoURL} name={authorUsername} size="xs" />
            </Link>
            <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                    <Link to={`/profile/${authorUsername}`} className="font-bold text-sm text-fg hover:underline">{authorUsername}</Link>
                    <span className="text-xs text-muted">{createdAt?.toDate ? formatDistanceToNow(createdAt.toDate(), { addSuffix: true, locale: es }) : ''}</span>
                </div>
                <p className="text-sm text-fg whitespace-pre-wrap break-words">{content}</p>
            </div>
        </div>
    );
}
