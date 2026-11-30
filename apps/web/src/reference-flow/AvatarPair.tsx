import { createContext, useContext } from 'react';

// A single choice owns both images; individual avatars never pick a theme themselves.
export const avatarPairs = [
  { id: 'forest', label: '动物园日常' },
  { id: 'break', label: '休息时光' },
  { id: 'winter', label: '冬日同行' },
  { id: 'summer', label: '夏日游玩' },
  { id: 'ears', label: '兔耳与猫耳' },
];
export const AvatarPairContext = createContext(avatarPairs[0]!);
export function avatarSource(id: string, you: boolean) {
  return `/avatar-pairs/${id}-${you ? 'you' : 'him'}.webp`;
}
export function Avatar({ you = false }: { you?: boolean }) {
  const pair = useContext(AvatarPairContext);
  return (
    <span
      className={`rf-avatar ${you ? 'rf-you' : ''}`}
      aria-label={you ? '你的头像' : '李泽言头像'}
      data-avatar-pair={pair.id}
      data-avatar-owner={you ? 'you' : 'him'}
    >
      <span className="rf-avatar-fallback" aria-hidden="true">
        {you ? '你' : '言'}
      </span>
      <img
        key={`${pair.id}-${you}`}
        src={avatarSource(pair.id, you)}
        alt=""
        onError={(e) => {
          e.currentTarget.hidden = true;
        }}
      />
    </span>
  );
}
