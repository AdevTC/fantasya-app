import React from 'react';

export default function PostSkeleton() {
    return (
        <div className="card p-4 sm:p-5 animate-pulse" aria-hidden="true">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-3" />
                <div className="flex-1 space-y-2">
                    <div className="h-3.5 bg-surface-3 rounded w-1/4" />
                    <div className="h-3 bg-surface-3 rounded w-1/6" />
                </div>
            </div>
            <div className="mt-4 space-y-2 sm:pl-[3.25rem]">
                <div className="h-3.5 bg-surface-3 rounded w-full" />
                <div className="h-3.5 bg-surface-3 rounded w-4/6" />
            </div>
        </div>
    );
}
