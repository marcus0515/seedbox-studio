import React from 'react';
import type { CompanionId, IslandId, MonsterDef, ToolId } from '../types';

export type SpriteAnimState = 'idle' | 'attack' | 'super' | 'hit' | 'dodge' | 'sleep' | 'victory';

/* =====================================================================
   Equipped Learning Tool Mini-Icon (Rendered in Companion's paw & Camp)
   ===================================================================== */
export const ToolIconSvg: React.FC<{ toolId: ToolId; size?: number }> = ({ toolId, size = 32 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {toolId === 'slingshot' && (
        <g>
          <path d="M24 41V25M24 25L14 11M24 25L34 11" stroke="#8C5324" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 12Q24 19 34 12" stroke="#D96B27" strokeWidth="3" strokeLinecap="round" />
          <circle cx="24" cy="15" r="4.5" fill="#F2B830" stroke="#8C5324" strokeWidth="1.8" />
        </g>
      )}
      {toolId === 'giant_pencil' && (
        <g transform="rotate(-32 24 24)">
          <rect x="19" y="8" width="10" height="26" rx="2" fill="#E86A4A" stroke="#7A2D1A" strokeWidth="2" />
          <rect x="19" y="8" width="10" height="6" rx="1.5" fill="#F4A8B8" stroke="#7A2D1A" strokeWidth="2" />
          <polygon points="19,34 29,34 24,44" fill="#F6DFC0" stroke="#7A2D1A" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="22.5,40 25.5,40 24,44" fill="#2B3D54" />
        </g>
      )}
      {toolId === 'cantonese_horn' && (
        <g>
          <path d="M11 28L32 14V34L11 28Z" fill="#F0AD3C" stroke="#8A570E" strokeWidth="2.4" strokeLinejoin="round" />
          <ellipse cx="33" cy="24" rx="4" ry="10" fill="#FFD97A" stroke="#8A570E" strokeWidth="2.2" />
          <path d="M39 19Q43 24 39 29" stroke="#D96B27" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M43 15Q48 24 43 33" stroke="#D96B27" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
        </g>
      )}
      {toolId === 'phonics_fork' && (
        <g>
          <path d="M16 9V22C16 27 20 30 24 30C28 30 32 27 32 22V9" stroke="#2B6499" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M24 30V41" stroke="#2B6499" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="24" cy="41" r="3.5" fill="#63B2F2" stroke="#1C446B" strokeWidth="1.8" />
          <path d="M9 13Q6 18 9 23M39 13Q42 18 39 23" stroke="#5EA9E8" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {toolId === 'number_rod' && (
        <g transform="rotate(-30 24 24)">
          <rect x="20" y="6" width="8" height="9" rx="1.5" fill="#C75138" stroke="#5A281A" strokeWidth="1.8" />
          <rect x="20" y="15" width="8" height="9" rx="1.5" fill="#2B6499" stroke="#1B3C5C" strokeWidth="1.8" />
          <rect x="20" y="24" width="8" height="9" rx="1.5" fill="#C75138" stroke="#5A281A" strokeWidth="1.8" />
          <rect x="20" y="33" width="8" height="9" rx="1.5" fill="#2B6499" stroke="#1B3C5C" strokeWidth="1.8" />
          <circle cx="24" cy="6" r="4" fill="#FFD95E" stroke="#9C6A0D" strokeWidth="1.6" />
        </g>
      )}
      {toolId === 'ruler_sword' && (
        <g transform="rotate(-32 24 24)">
          <rect x="20" y="6" width="8" height="27" rx="2" fill="#F2C85B" stroke="#8C6214" strokeWidth="2" />
          <path d="M20 12H24M20 17H25M20 22H24M20 27H25" stroke="#8C6214" strokeWidth="1.8" />
          <rect x="14" y="33" width="20" height="4.5" rx="2" fill="#2B6499" />
          <rect x="21.5" y="37.5" width="5" height="6.5" rx="2" fill="#8C5324" />
        </g>
      )}
      {toolId === 'star_lens' && (
        <g>
          <circle cx="21" cy="20" r="11" fill="#E9E2FA" stroke="#6E4491" strokeWidth="3.5" />
          <path d="M29 28L39 39" stroke="#8C5324" strokeWidth="5.5" strokeLinecap="round" />
          <polygon points="21,13 23,18 28,18 24,21 25.5,26 21,23 16.5,26 18,21 14,18 19,18" fill="#F4B938" />
        </g>
      )}
      {toolId === 'abacus_shield' && (
        <g>
          <rect x="9" y="10" width="30" height="28" rx="6" fill="#F7EAD2" stroke="#8C5A24" strokeWidth="3" />
          <line x1="12" y1="19" x2="36" y2="19" stroke="#8C5A24" strokeWidth="2" />
          <line x1="12" y1="29" x2="36" y2="29" stroke="#8C5A24" strokeWidth="2" />
          <circle cx="17" cy="19" r="3.4" fill="#C75138" />
          <circle cx="24" cy="19" r="3.4" fill="#C75138" />
          <circle cx="31" cy="19" r="3.4" fill="#F0AD3C" />
          <circle cx="17" cy="29" r="3.4" fill="#2F7D57" />
          <circle cx="24" cy="29" r="3.4" fill="#2B6499" />
        </g>
      )}
      {toolId === 'leaf_wand' && (
        <g>
          <path d="M12 39L30 18" stroke="#7D4E26" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M28 18C26 9 35 6 40 9C41 16 35 22 28 18Z" fill="#46A06B" stroke="#1E593C" strokeWidth="2.2" />
          <circle cx="22" cy="12" r="2.6" fill="#FFD65C" />
          <circle cx="37" cy="24" r="2.2" fill="#FFD65C" />
        </g>
      )}
      {toolId === 'rainbow_crown' && (
        <g>
          <path d="M8 33L11 16L19 24L24 12L29 24L37 16L40 33H8Z" fill="#F5C042" stroke="#99640E" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="24" cy="26" r="3.2" fill="#C75138" />
          <circle cx="15" cy="28" r="2.4" fill="#2B6499" />
          <circle cx="33" cy="28" r="2.4" fill="#2F7D57" />
        </g>
      )}
    </svg>
  );
};

/* =====================================================================
   8 Original Storybook Forest Spirit Companions
   ===================================================================== */
export const CompanionSprite: React.FC<{
  id: CompanionId;
  state?: SpriteAnimState;
  toolId?: ToolId;
  size?: number;
}> = ({ id, state = 'idle', toolId, size = 84 }) => {
  const happy = state === 'victory' || state === 'super' || state === 'attack';

  const renderFace = (eyeY = 53, mouthY = 63, dark = '#2C211A') => (
    <g>
      {happy ? (
        <>
          <path d={`M36 ${eyeY}Q40 ${eyeY - 5} 44 ${eyeY}`} stroke={dark} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d={`M56 ${eyeY}Q60 ${eyeY - 5} 64 ${eyeY}`} stroke={dark} strokeWidth="3.2" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <circle cx="40" cy={eyeY} r="4.2" fill={dark} />
          <circle cx="60" cy={eyeY} r="4.2" fill={dark} />
          <circle cx="41.4" cy={eyeY - 1.5} r="1.4" fill="#FFF" />
          <circle cx="61.4" cy={eyeY - 1.5} r="1.4" fill="#FFF" />
        </>
      )}
      <ellipse cx="32" cy={eyeY + 7} rx="4.5" ry="2.6" fill="#F29595" opacity="0.65" />
      <ellipse cx="68" cy={eyeY + 7} rx="4.5" ry="2.6" fill="#F29595" opacity="0.65" />
      <path d={`M45 ${mouthY}Q50 ${mouthY + 5.5} 55 ${mouthY}`} stroke={dark} strokeWidth="2.8" strokeLinecap="round" fill="none" />
    </g>
  );

  return (
    <div className={`rpg-sprite-wrap companion state-${state}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        {/* Soft shadow */}
        <ellipse cx="50" cy="91" rx="28" ry="6" fill="rgba(45,35,20,0.16)" />

        {id === 'fox' && (
          <g>
            {/* Fluffy tail */}
            <path d="M22 76C8 72 8 54 18 52C26 51 28 64 31 73Z" fill="#E67A35" stroke="#7A3A12" strokeWidth="2.6" />
            <path d="M12 58C11 53 16 51 19 54C18 58 14 60 12 58Z" fill="#FFF9F0" />
            {/* Body */}
            <ellipse cx="50" cy="76" rx="20" ry="15" fill="#E67A35" stroke="#7A3A12" strokeWidth="2.6" />
            <ellipse cx="50" cy="78" rx="11" ry="10" fill="#FFF6E8" />
            {/* Ears */}
            <polygon points="26,42 22,16 44,30" fill="#E67A35" stroke="#7A3A12" strokeWidth="2.6" strokeLinejoin="round" />
            <polygon points="28,38 26,23 39,31" fill="#FCE2CC" />
            <polygon points="74,42 78,16 56,30" fill="#E67A35" stroke="#7A3A12" strokeWidth="2.6" strokeLinejoin="round" />
            <polygon points="72,38 74,23 61,31" fill="#FCE2CC" />
            {/* Head */}
            <ellipse cx="50" cy="51" rx="26" ry="22" fill="#EE863F" stroke="#7A3A12" strokeWidth="2.6" />
            <path d="M26 56Q50 48 74 56Q67 73 50 73Q33 73 26 56Z" fill="#FFF8EE" />
            <ellipse cx="50" cy="58" rx="4" ry="2.8" fill="#3B261A" />
            {/* Forest leaf scarf */}
            <path d="M34 69Q50 76 66 69L63 77Q50 82 37 77Z" fill="#3E8E5B" stroke="#1E5434" strokeWidth="2" />
            {renderFace(51, 62)}
          </g>
        )}

        {id === 'bear' && (
          <g>
            <circle cx="29" cy="29" r="10" fill="#A66B41" stroke="#5A371E" strokeWidth="2.6" />
            <circle cx="29" cy="29" r="5" fill="#DFB28C" />
            <circle cx="71" cy="29" r="10" fill="#A66B41" stroke="#5A371E" strokeWidth="2.6" />
            <circle cx="71" cy="29" r="5" fill="#DFB28C" />
            <ellipse cx="50" cy="76" rx="22" ry="15" fill="#A66B41" stroke="#5A371E" strokeWidth="2.6" />
            <ellipse cx="50" cy="78" rx="13" ry="10" fill="#E8C6A4" />
            <circle cx="50" cy="50" r="24" fill="#B3774B" stroke="#5A371E" strokeWidth="2.6" />
            <ellipse cx="50" cy="59" rx="11" ry="8.5" fill="#F2D7BC" />
            <ellipse cx="50" cy="56" rx="4.2" ry="3" fill="#3D2618" />
            <path d="M33 68Q50 75 67 68L65 76Q50 81 35 76Z" fill="#C75138" stroke="#7A2A1A" strokeWidth="2" />
            {renderFace(48, 61)}
          </g>
        )}

        {id === 'bunny' && (
          <g>
            <ellipse cx="37" cy="21" rx="7.5" ry="18" transform="rotate(-10 37 21)" fill="#FFFDF9" stroke="#7D6B66" strokeWidth="2.5" />
            <ellipse cx="37" cy="22" rx="3.8" ry="11" transform="rotate(-10 37 22)" fill="#F9C5D2" />
            <ellipse cx="63" cy="21" rx="7.5" ry="18" transform="rotate(10 63 21)" fill="#FFFDF9" stroke="#7D6B66" strokeWidth="2.5" />
            <ellipse cx="63" cy="22" rx="3.8" ry="11" transform="rotate(10 63 22)" fill="#F9C5D2" />
            <ellipse cx="50" cy="77" rx="19" ry="14" fill="#FFFDF9" stroke="#7D6B66" strokeWidth="2.5" />
            <circle cx="50" cy="53" r="23" fill="#FFFDF9" stroke="#7D6B66" strokeWidth="2.5" />
            <polygon points="47,57 53,57 50,60" fill="#E37C98" />
            <path d="M35 70Q50 77 65 70L63 77Q50 82 37 77Z" fill="#5D9AD4" stroke="#2B5B8A" strokeWidth="2" />
            {renderFace(51, 62)}
          </g>
        )}

        {id === 'owl' && (
          <g>
            <ellipse cx="50" cy="61" rx="25" ry="28" fill="#3E7C94" stroke="#1E4657" strokeWidth="2.6" />
            <ellipse cx="50" cy="72" rx="16" ry="14" fill="#EBF4F7" />
            <path d="M41 70L45 74L49 70M51 70L55 74L59 70" stroke="#7AA5B5" strokeWidth="2" strokeLinecap="round" fill="none" />
            {/* Ear tufts */}
            <polygon points="28,39 24,23 40,32" fill="#2E6278" stroke="#1E4657" strokeWidth="2.4" strokeLinejoin="round" />
            <polygon points="72,39 76,23 60,32" fill="#2E6278" stroke="#1E4657" strokeWidth="2.4" strokeLinejoin="round" />
            {/* Glasses / eye rings */}
            <circle cx="39" cy="49" r="10.5" fill="#FFFDF8" stroke="#E8AA3B" strokeWidth="2.6" />
            <circle cx="61" cy="49" r="10.5" fill="#FFFDF8" stroke="#E8AA3B" strokeWidth="2.6" />
            <polygon points="46,56 54,56 50,63" fill="#F0A832" stroke="#99610B" strokeWidth="1.8" strokeLinejoin="round" />
            {renderFace(49, 64)}
          </g>
        )}

        {id === 'hedgehog' && (
          <g>
            <path d="M18 58L14 45L24 38L23 25L36 27L46 16L54 24L67 19L71 31L83 34L81 48L86 60L75 74H25Z" fill="#7D522D" stroke="#472D17" strokeWidth="2.5" strokeLinejoin="round" />
            <ellipse cx="50" cy="64" rx="24" ry="22" fill="#F2D7B6" stroke="#6E4A28" strokeWidth="2.5" />
            <ellipse cx="50" cy="61" rx="4.2" ry="3" fill="#3B261A" />
            {renderFace(55, 66)}
          </g>
        )}

        {id === 'squirrel' && (
          <g>
            <path d="M26 76C6 74 4 36 22 30C34 26 36 44 26 52C34 56 32 70 26 76Z" fill="#C9643B" stroke="#6E3018" strokeWidth="2.5" />
            <ellipse cx="52" cy="76" rx="19" ry="14" fill="#C9643B" stroke="#6E3018" strokeWidth="2.5" />
            <ellipse cx="52" cy="78" rx="11" ry="9" fill="#FAE7D2" />
            <ellipse cx="36" cy="29" rx="6" ry="9" fill="#C9643B" stroke="#6E3018" strokeWidth="2.4" />
            <ellipse cx="68" cy="29" rx="6" ry="9" fill="#C9643B" stroke="#6E3018" strokeWidth="2.4" />
            <circle cx="52" cy="51" r="22" fill="#D97348" stroke="#6E3018" strokeWidth="2.5" />
            <ellipse cx="52" cy="59" rx="12" ry="8" fill="#FAE7D2" />
            <rect x="49" y="61" width="6" height="5" rx="1.5" fill="#FFF" stroke="#6E3018" strokeWidth="1.4" />
            {renderFace(49, 59)}
          </g>
        )}

        {id === 'deer' && (
          <g>
            {/* Golden branch antlers */}
            <path d="M36 30L30 14M33 22L24 19M64 30L70 14M67 22L76 19" stroke="#9C6E33" strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="28" cy="39" rx="9" ry="5" transform="rotate(-20 28 39)" fill="#C9935B" stroke="#6E4B27" strokeWidth="2.2" />
            <ellipse cx="72" cy="39" rx="9" ry="5" transform="rotate(20 72 39)" fill="#C9935B" stroke="#6E4B27" strokeWidth="2.2" />
            <ellipse cx="50" cy="77" rx="19" ry="14" fill="#C9935B" stroke="#6E4B27" strokeWidth="2.5" />
            <circle cx="42" cy="75" r="2.2" fill="#FFF7E6" />
            <circle cx="58" cy="78" r="2.2" fill="#FFF7E6" />
            <circle cx="50" cy="52" r="22" fill="#D6A169" stroke="#6E4B27" strokeWidth="2.5" />
            <ellipse cx="50" cy="60" rx="10" ry="7" fill="#FFF4E0" />
            <ellipse cx="50" cy="57" rx="3.8" ry="2.6" fill="#3B261A" />
            {renderFace(49, 62)}
          </g>
        )}

        {id === 'dragon' && (
          <g>
            {/* Cute emerald-violet wings */}
            <path d="M26 68C10 60 8 42 22 44C26 48 28 58 29 66Z" fill="#A06AC4" stroke="#532B6E" strokeWidth="2.4" />
            <path d="M74 68C90 60 92 42 78 44C74 48 72 58 71 66Z" fill="#A06AC4" stroke="#532B6E" strokeWidth="2.4" />
            {/* Horns */}
            <polygon points="34,34 29,17 42,29" fill="#F4C144" stroke="#8C620D" strokeWidth="2.2" strokeLinejoin="round" />
            <polygon points="66,34 71,17 58,29" fill="#F4C144" stroke="#8C620D" strokeWidth="2.2" strokeLinejoin="round" />
            <ellipse cx="50" cy="76" rx="20" ry="15" fill="#7D4D9C" stroke="#45245C" strokeWidth="2.5" />
            <ellipse cx="50" cy="78" rx="11" ry="10" fill="#FFE8A3" />
            <circle cx="50" cy="50" r="23" fill="#8C59AD" stroke="#45245C" strokeWidth="2.5" />
            <circle cx="50" cy="30" r="4" fill="#F4C144" />
            {renderFace(49, 61, '#261433')}
          </g>
        )}
      </svg>

      {toolId && (
        <div className="sprite-tool-badge">
          <ToolIconSvg toolId={toolId} size={Math.round(size * 0.4)} />
        </div>
      )}
    </div>
  );
};

/* =====================================================================
   20 Playful Mischievous Island Monsters & Bosses
   ===================================================================== */
export const MonsterSprite: React.FC<{
  monster: MonsterDef;
  state?: SpriteAnimState;
  size?: number;
  silhouette?: boolean;
}> = ({ monster, state = 'idle', size = 86, silhouette = false }) => {
  const fillMain = silhouette ? '#C7BFB2' : monster.color;
  const fillAccent = silhouette ? '#DBD4C8' : monster.accent;
  const strokeMain = silhouette ? '#9E9689' : '#2C211A';

  const renderMonsterEyes = (y = 48) => {
    if (silhouette) {
      return (
        <text x="50" y="58" textAnchor="middle" fill="#827A6E" fontSize="26" fontWeight="900">
          ?
        </text>
      );
    }
    if (state === 'hit') {
      return (
        <g stroke="#2C211A" strokeWidth="3.2" strokeLinecap="round" fill="none">
          <path d={`M34 ${y - 4}L42 ${y + 4}M42 ${y - 4}L34 ${y + 4}`} />
          <path d={`M58 ${y - 4}L66 ${y + 4}M66 ${y - 4}L58 ${y + 4}`} />
          <ellipse cx="50" cy={y + 13} rx="6" ry="5" fill="#2C211A" />
        </g>
      );
    }
    if (state === 'sleep') {
      return (
        <g stroke="#2C211A" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d={`M34 ${y}Q39 ${y + 4} 44 ${y}`} />
          <path d={`M56 ${y}Q61 ${y + 4} 66 ${y}`} />
          <circle cx="50" cy={y + 12} r="3.2" fill="#2C211A" />
        </g>
      );
    }
    if (state === 'victory') {
      return (
        <g>
          <path d={`M34 ${y + 1}Q39 ${y - 5} 44 ${y + 1}`} stroke="#2C211A" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d={`M56 ${y + 1}Q61 ${y - 5} 66 ${y + 1}`} stroke="#2C211A" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d={`M43 ${y + 10}Q50 ${y + 17} 57 ${y + 10}`} stroke="#2C211A" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </g>
      );
    }
    return (
      <g>
        <circle cx="39" cy={y} r="6.5" fill="#FFF" stroke="#2C211A" strokeWidth="2.2" />
        <circle cx="61" cy={y} r="6.5" fill="#FFF" stroke="#2C211A" strokeWidth="2.2" />
        <circle cx="39" cy={y} r="3.4" fill="#2C211A" />
        <circle cx="61" cy={y} r="3.4" fill="#2C211A" />
        <circle cx="40.5" cy={y - 1.5} r="1.2" fill="#FFF" />
        <circle cx="62.5" cy={y - 1.5} r="1.2" fill="#FFF" />
        {/* Playful mischievous grin with tiny tooth */}
        <path d={`M42 ${y + 11}Q50 ${y + 16} 58 ${y + 11}`} stroke="#2C211A" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <polygon points={`46,${y + 12.5} 49,${y + 12.5} 47.5,${y + 16}`} fill="#FFF" />
      </g>
    );
  };

  return (
    <div className={`rpg-sprite-wrap monster state-${state}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <ellipse cx="50" cy="91" rx="28" ry="6" fill="rgba(45,35,20,0.16)" />

        {/* Boss Crown */}
        {monster.isBoss && !silhouette && (
          <path d="M34 22L38 10L46 17L50 8L54 17L62 10L66 22Z" fill="#F5C042" stroke="#8C5B0A" strokeWidth="2.2" strokeLinejoin="round" />
        )}

        {/* Distinct cute silhouettes */}
        {monster.shape === 'cloud' && (
          <g>
            <path d="M24 72C14 72 10 60 18 52C16 40 28 30 40 34C46 24 62 26 66 36C78 34 86 46 80 56C86 64 80 74 70 74H24Z" fill={fillMain} stroke={strokeMain} strokeWidth="2.8" strokeLinejoin="round" />
            <ellipse cx="50" cy="64" rx="18" ry="8" fill={fillAccent} opacity="0.55" />
          </g>
        )}

        {monster.shape === 'shroom' && (
          <g>
            <rect x="34" y="54" width="32" height="30" rx="12" fill={fillAccent} stroke={strokeMain} strokeWidth="2.6" />
            <path d="M16 56C16 28 84 28 84 56Z" fill={fillMain} stroke={strokeMain} strokeWidth="2.8" strokeLinejoin="round" />
            <circle cx="34" cy="40" r="5" fill="#FFF" opacity="0.85" />
            <circle cx="64" cy="39" r="6" fill="#FFF" opacity="0.85" />
            <circle cx="50" cy="32" r="4" fill="#FFF" opacity="0.85" />
          </g>
        )}

        {monster.shape === 'bat' && (
          <g>
            <path d="M26 52C8 36 6 58 18 68L30 62Z" fill={fillMain} stroke={strokeMain} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M74 52C92 36 94 58 82 68L70 62Z" fill={fillMain} stroke={strokeMain} strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="34,36 30,19 45,30" fill={fillMain} stroke={strokeMain} strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="66,36 70,19 55,30" fill={fillMain} stroke={strokeMain} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="50" cy="54" r="24" fill={fillMain} stroke={strokeMain} strokeWidth="2.6" />
          </g>
        )}

        {monster.shape === 'gear' && (
          <g>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect key={deg} x="44" y="16" width="12" height="14" rx="3" fill={fillMain} stroke={strokeMain} strokeWidth="2.2" transform={`rotate(${deg} 50 53)`} />
            ))}
            <circle cx="50" cy="53" r="26" fill={fillMain} stroke={strokeMain} strokeWidth="2.8" />
            <circle cx="50" cy="53" r="19" fill={fillAccent} />
          </g>
        )}

        {(monster.shape === 'tanuki' ||
          monster.shape === 'inkblob' ||
          monster.shape === 'bubble' ||
          monster.shape === 'scale' ||
          monster.shape === 'trainling' ||
          monster.shape === 'snowman' ||
          monster.shape === 'heartling' ||
          monster.shape === 'boss_king' ||
          monster.shape === 'boss_eagle' ||
          monster.shape === 'boss_golem' ||
          monster.shape === 'boss_dragon') && (
          <g>
            {/* Ears / horns / spikes */}
            <polygon points="28,40 20,21 41,31" fill={fillMain} stroke={strokeMain} strokeWidth="2.6" strokeLinejoin="round" />
            <polygon points="72,40 80,21 59,31" fill={fillMain} stroke={strokeMain} strokeWidth="2.6" strokeLinejoin="round" />
            {/* Chubby round monster body */}
            <ellipse cx="50" cy="56" rx="28" ry="26" fill={fillMain} stroke={strokeMain} strokeWidth="2.8" />
            <ellipse cx="50" cy="65" rx="17" ry="12" fill={fillAccent} />
            {/* Little feet */}
            <ellipse cx="36" cy="83" rx="8" ry="5" fill={fillMain} stroke={strokeMain} strokeWidth="2.2" />
            <ellipse cx="64" cy="83" rx="8" ry="5" fill={fillMain} stroke={strokeMain} strokeWidth="2.2" />
          </g>
        )}

        {renderMonsterEyes(monster.shape === 'shroom' ? 66 : 51)}

        {/* Sleep Zzz bubble when Pause-on-Hint is active */}
        {state === 'sleep' && !silhouette && (
          <g className="sleep-zzz">
            <text x="76" y="26" fill="#2B6499" fontSize="14" fontWeight="900">Z</text>
            <text x="86" y="16" fill="#2B6499" fontSize="11" fontWeight="900" opacity="0.75">z</text>
          </g>
        )}
      </svg>
    </div>
  );
};

/* =====================================================================
   4 Floating Adventure Island Illustrations (Storybook Map Cards)
   ===================================================================== */
export const IslandArtwork: React.FC<{ islandId: IslandId }> = ({ islandId }) => {
  return (
    <svg viewBox="0 0 260 124" className="island-art-svg" aria-hidden="true">
      {islandId === 'forest_zh' && (
        <g>
          <defs>
            <linearGradient id="skyZh" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D7F0DC" />
              <stop offset="100%" stopColor="#FFF8E8" />
            </linearGradient>
          </defs>
          <rect width="260" height="124" fill="url(#skyZh)" />
          <circle cx="222" cy="28" r="14" fill="#FFE083" />
          {/* Floating island base */}
          <path d="M40 84 Q130 122 220 84 L206 76 H54 Z" fill="#A8784A" stroke="#6E4A28" strokeWidth="2.4" />
          <ellipse cx="130" cy="78" rx="92" ry="18" fill="#68AC6B" stroke="#366E3A" strokeWidth="2.4" />
          {/* Storybook trees & wooden pagoda sign */}
          <rect x="74" y="48" width="9" height="28" rx="3" fill="#8C5932" />
          <circle cx="78" cy="42" r="20" fill="#469657" stroke="#285E34" strokeWidth="2.2" />
          <rect x="172" y="52" width="8" height="24" rx="3" fill="#8C5932" />
          <circle cx="176" cy="46" r="17" fill="#5CB067" stroke="#285E34" strokeWidth="2.2" />
          {/* Giant wooden Hanzi block */}
          <rect x="108" y="34" width="44" height="44" rx="10" fill="#FFFDF6" stroke="#C45335" strokeWidth="3" />
          <text x="130" y="64" textAnchor="middle" fill="#C45335" fontSize="24" fontWeight="900">字</text>
        </g>
      )}

      {islandId === 'sky_en' && (
        <g>
          <defs>
            <linearGradient id="skyEn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBE7FF" />
              <stop offset="100%" stopColor="#F5FAFF" />
            </linearGradient>
          </defs>
          <rect width="260" height="124" fill="url(#skyEn)" />
          {/* Rainbow arc */}
          <path d="M58 84 A72 64 0 0 1 202 84" fill="none" stroke="#F4978E" strokeWidth="6" />
          <path d="M64 84 A66 58 0 0 1 196 84" fill="none" stroke="#F9D56E" strokeWidth="6" />
          <path d="M70 84 A60 52 0 0 1 190 84" fill="none" stroke="#78C2AD" strokeWidth="6" />
          {/* Floating cloud island */}
          <path d="M44 86 C36 86 32 74 44 70 C48 56 68 54 78 64 C90 52 118 52 130 62 C142 52 170 52 182 64 C194 56 214 60 214 72 C226 76 220 88 208 88 H44 Z" fill="#FFFFFF" stroke="#7EB2DC" strokeWidth="2.6" />
          {/* Phonics tiles */}
          <rect x="78" y="34" width="32" height="36" rx="8" fill="#FDF2EE" stroke="#C45335" strokeWidth="2.6" />
          <text x="94" y="59" textAnchor="middle" fill="#C45335" fontSize="20" fontWeight="900">A</text>
          <rect x="114" y="26" width="32" height="36" rx="8" fill="#EDF5FC" stroke="#2B6499" strokeWidth="2.6" />
          <text x="130" y="51" textAnchor="middle" fill="#2B6499" fontSize="20" fontWeight="900">B</text>
          <rect x="150" y="34" width="32" height="36" rx="8" fill="#FEF7E4" stroke="#C48322" strokeWidth="2.6" />
          <text x="166" y="59" textAnchor="middle" fill="#C48322" fontSize="20" fontWeight="900">C</text>
        </g>
      )}

      {islandId === 'blocks_math' && (
        <g>
          <defs>
            <linearGradient id="skyMath" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D6F2E4" />
              <stop offset="100%" stopColor="#FCF8EB" />
            </linearGradient>
          </defs>
          <rect width="260" height="124" fill="url(#skyMath)" />
          <path d="M40 86 Q130 120 220 86 L206 78 H54 Z" fill="#9E7B52" stroke="#664A2B" strokeWidth="2.4" />
          <ellipse cx="130" cy="79" rx="92" ry="17" fill="#5FA87D" stroke="#2B6B46" strokeWidth="2.4" />
          {/* Wooden blocks & steam train silhouette */}
          <rect x="64" y="48" width="30" height="30" rx="6" fill="#E3644B" stroke="#852E1E" strokeWidth="2.4" />
          <text x="79" y="69" textAnchor="middle" fill="#FFF" fontSize="18" fontWeight="900">1</text>
          <rect x="100" y="38" width="32" height="40" rx="6" fill="#2B6499" stroke="#193F63" strokeWidth="2.4" />
          <text x="116" y="64" textAnchor="middle" fill="#FFF" fontSize="19" fontWeight="900">+</text>
          <rect x="138" y="48" width="30" height="30" rx="6" fill="#F0B13A" stroke="#96650D" strokeWidth="2.4" />
          <text x="153" y="69" textAnchor="middle" fill="#FFF" fontSize="18" fontWeight="900">2</text>
          <circle cx="190" cy="60" r="14" fill="#FFFDF6" stroke="#2F7D57" strokeWidth="2.8" />
          <text x="190" y="66" textAnchor="middle" fill="#2F7D57" fontSize="17" fontWeight="900">3</text>
        </g>
      )}

      {islandId === 'star_p1' && (
        <g>
          <defs>
            <linearGradient id="skyP1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6D8F8" />
              <stop offset="100%" stopColor="#FFF7E8" />
            </linearGradient>
          </defs>
          <rect width="260" height="124" fill="url(#skyP1)" />
          <path d="M48 88 Q130 120 212 88 L198 80 H62 Z" fill="#8E75A8" stroke="#533B6B" strokeWidth="2.4" />
          <ellipse cx="130" cy="82" rx="84" ry="15" fill="#B598D6" stroke="#5F4080" strokeWidth="2.4" />
          {/* Starlight Tower */}
          <rect x="108" y="38" width="44" height="44" rx="6" fill="#FFFBF2" stroke="#7D4D8C" strokeWidth="2.8" />
          <polygon points="102,40 130,12 158,40" fill="#7D4D8C" stroke="#4D2959" strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="130,18 133,26 142,26 135,31 137,39 130,34 123,39 125,31 118,26 127,26" fill="#FFD452" />
          <text x="130" y="67" textAnchor="middle" fill="#7D4D8C" fontSize="18" fontWeight="900">P1</text>
          <circle cx="72" cy="36" r="5" fill="#FFD452" />
          <circle cx="192" cy="30" r="6" fill="#FFD452" />
        </g>
      )}
    </svg>
  );
};

/* =====================================================================
   3-Tap Interactive Wooden & Gold Treasure Chest SVG
   ===================================================================== */
export const TreasureChestSvg: React.FC<{ taps: number; size?: number }> = ({ taps, size = 148 }) => {
  const opened = taps >= 3;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      className={`chest-svg taps-${taps}`}
      aria-hidden="true"
    >
      {/* Golden aura behind chest */}
      {taps >= 1 && (
        <circle
          cx="70"
          cy="74"
          r={opened ? 58 : 42 + taps * 6}
          fill={opened ? '#FFE27A' : '#FFF0B3'}
          opacity={opened ? 0.72 : 0.45}
        />
      )}
      <ellipse cx="70" cy="118" rx="46" ry="9" fill="rgba(45,35,20,0.18)" />

      {/* Base box */}
      <rect x="26" y="68" width="88" height="48" rx="10" fill="#B56F34" stroke="#5E3514" strokeWidth="3.2" />
      <rect x="26" y="68" width="88" height="10" fill="#F0B93E" stroke="#5E3514" strokeWidth="2.6" />
      <rect x="42" y="68" width="10" height="48" fill="#F0B93E" stroke="#5E3514" strokeWidth="2.2" />
      <rect x="88" y="68" width="10" height="48" fill="#F0B93E" stroke="#5E3514" strokeWidth="2.2" />

      {/* Lid */}
      <g transform={opened ? 'translate(0,-16) rotate(-18 28 66)' : taps === 2 ? 'rotate(-5 70 68)' : undefined}>
        <path d="M24 68 C24 38 116 38 116 68 Z" fill="#C97E3D" stroke="#5E3514" strokeWidth="3.2" />
        <path d="M42 48 V68 M98 48 V68" stroke="#F0B93E" strokeWidth="8" />
        <path d="M24 68 H116" stroke="#F0B93E" strokeWidth="6" />
      </g>

      {/* Lock emblem */}
      {!opened ? (
        <g>
          <rect x="59" y="62" width="22" height="22" rx="6" fill="#FFD65E" stroke="#7A4F0B" strokeWidth="2.6" />
          <circle cx="70" cy="72" r="3.4" fill="#5E3514" />
        </g>
      ) : (
        /* Bursting stars & coins when opened */
        <g>
          <circle cx="52" cy="54" r="9" fill="#FFD65E" stroke="#99640E" strokeWidth="2.2" />
          <circle cx="70" cy="44" r="11" fill="#FFE680" stroke="#99640E" strokeWidth="2.2" />
          <circle cx="88" cy="54" r="9" fill="#FFD65E" stroke="#99640E" strokeWidth="2.2" />
          <text x="70" y="49" textAnchor="middle" fill="#99640E" fontSize="13" fontWeight="900">★</text>
        </g>
      )}
    </svg>
  );
};
