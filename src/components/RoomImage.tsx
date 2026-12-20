import React, { useState } from 'react';
import { Bed } from 'lucide-react';
import roomDoubleImg from '../assets/images/room_double_deluxe_1797781791143.jpg';
import roomFamilyImg from '../assets/images/room_family_suite_1797781790634.jpg';
import lobbyHeroImg from '../assets/images/hotel_lobby_hero_1797781789442.jpg';

export const HOTEL_LOBBY_IMAGE = lobbyHeroImg;

export function getRoomPhoto(roomType: string, customUrl?: string): string {
  if (customUrl && customUrl.trim().length > 0) return customUrl;
  const normalized = (roomType || '').toLowerCase();
  if (normalized.includes('four') || normalized.includes('family') || normalized.includes('suite')) {
    return roomFamilyImg;
  }
  return roomDoubleImg;
}

interface RoomImageProps {
  roomType: string;
  customUrl?: string;
  alt: string;
  className?: string;
}

export const RoomImage: React.FC<RoomImageProps> = ({ roomType, customUrl, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const src = getRoomPhoto(roomType, customUrl);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-stone-100 text-slate-400 ${className}`}
      >
        <Bed size={28} strokeWidth={1.5} />
        <span className="mt-1.5 text-xs font-medium text-slate-500">{roomType || 'Guest Room'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};
