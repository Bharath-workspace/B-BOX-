import React from 'react';

interface ConnectorLogoProps {
  id: string;
  className?: string;
  size?: number;
}

export const ConnectorLogo: React.FC<ConnectorLogoProps> = ({ id, className = "w-6 h-6", size }) => {
  const style = size ? { width: size, height: size } : undefined;

  switch (id) {
    case 'bbox':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="48" height="48" rx="14" fill="#2563EB" />
          <path d="M14 12H26C29.3137 12 32 14.6863 32 18C32 20.3706 30.6277 22.4208 28.6477 23.3854C31.2584 24.3644 33.1111 26.8665 33.1111 29.8182C33.1111 33.7846 29.8957 37 25.9293 37H14V12Z" fill="white" />
          <path d="M20 17H25C26.6569 17 28 18.3431 28 20C28 21.6569 26.6569 23 25 23H20V17Z" fill="#2563EB" />
          <path d="M20 26H25.9293C27.5862 26 28.9293 27.3431 28.9293 29C28.9293 30.6569 27.5862 32 25.9293 32H20V26Z" fill="#2563EB" />
        </svg>
      );

    case 'firebase-auth':
    case 'firebase':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg">
          <path fill="#FFCA28" d="M4.66 18.52l4.83-8.89-2.73-5.2c-.22-.42-.82-.44-1.07-.04L1.08 11.89c-.27.46-.17 1.05.24 1.39l3.34 5.24z"/>
          <path fill="#FFA000" d="M12.06 18.52l2.45-4.52-4.9-9.35c-.23-.44-.86-.44-1.09 0L6.76 8.01l4.83 8.89.47 1.62z"/>
          <path fill="#F57C00" d="M1.32 13.28l3.34 5.24L12 22.8c.37.21.83.21 1.2 0l7.34-4.28 1.4-8.89c.07-.47-.25-.9-.72-.94-.09-.01-.18 0-.26.04L1.32 13.28z"/>
          <path fill="#FFCA28" d="M20.54 8.76L12.06 18.52l7.28 4.28c.37.21.83.21 1.2 0l2.38-1.39c.53-.31.72-.98.42-1.52L20.54 8.76z"/>
        </svg>
      );

    case 'cloud-firestore':
    case 'firestore':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg">
          <path fill="#FFCA28" d="M12 2L3.5 6.5v11L12 22l8.5-4.5v-11L12 2z"/>
          <path fill="#FFA000" d="M12 22l8.5-4.5v-11L12 2v20z"/>
          <path fill="#F57C00" d="M12 6.5l-5 2.65v5.7L12 17.5l5-2.65v-5.7L12 6.5z"/>
          <path fill="#FFF" opacity="0.85" d="M12 8.8l3 1.6v3.2L12 15.2l-3-1.6v-3.2l3-1.6z"/>
        </svg>
      );

    case 'firebase-storage':
    case 'storage':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M19 4H5C3.89 4 3 4.9 3 6v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2z"/>
          <path fill="#3367D6" d="M19 4H5C3.89 4 3 4.9 3 6v4h18V6c0-1.1-.9-2-2-2z"/>
          <circle cx="6.5" cy="8" r="1.2" fill="#FFF"/>
          <circle cx="10" cy="8" r="1.2" fill="#FFF"/>
          <path fill="#FFCA28" d="M14 11.5l1.8 3.3-1-1.9c-.08-.16-.3-.17-.39-.02l-2.1 3.5 1.69 2.52 4.41-2.58.7-5.32c.03-.24-.15-.46-.38-.48-.04 0-.09 0-.13.02L14 11.5z"/>
          <path fill="#FFA000" d="M14 11.5l.9 1.6-1.8-3.4c-.09-.16-.31-.16-.4 0l-1.3 2.5 1.8 3.3.8-4z"/>
        </svg>
      );

    case 'google-drive':
      return (
        <svg viewBox="0 0 87.3 78" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/>
          <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44c-.8 1.4-1.2 2.95-1.2 4.5h27.5z" fill="#00ac47"/>
          <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.5l5.85 10.15z" fill="#ea4335"/>
          <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/>
          <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/>
          <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/>
        </svg>
      );

    case 'google-sheets':
      return (
        <svg viewBox="0 0 192 192" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#0F9D58" d="M148 180H44a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16h76l44 44v108a16 16 0 0 1-16 16z"/>
          <path fill="#87CEAC" d="M120 12v44h44"/>
          <path fill="#0B8043" d="M120 56l44 44v-44z" opacity="0.15"/>
          <path fill="#FFF" d="M52 74h88v72H52z"/>
          <path fill="#0F9D58" d="M56 78h40v18H56zm44 0h40v18h-40zm-44 22h40v18H56zm44 0h40v18h-40zm-44 22h40v18H56zm44 0h40v18h-40z"/>
        </svg>
      );

    case 'gmail':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M2.5 19.5h3.5v-9L2.5 7.8v11.7z"/>
          <path fill="#34A853" d="M18 19.5h3.5c.8 0 1.5-.7 1.5-1.5V7.8L18 10.5v9z"/>
          <path fill="#EA4335" d="M18 4.5l-6 4.5-6-4.5H3.5C2.7 4.5 2 5.2 2 6v1.8l10 7.2 10-7.2V6c0-.8-.7-1.5-1.5-1.5H18z"/>
          <path fill="#FBBC04" d="M2 7.8v.2l10 7 10-7v-.2L18 10.5 12 15 6 10.5 2 7.8z"/>
        </svg>
      );

    case 'google-calendar':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#FFF"/>
          <path fill="#4285F4" d="M21.5 6v13c0 1.4-1.1 2.5-2.5 2.5h-13c-1.4 0-2.5-1.1-2.5-2.5V6H21.5z" opacity="0"/>
          {/* Calendar 4 color border */}
          <path fill="#4285F4" d="M6 2.5C4.1 2.5 2.5 4.1 2.5 6v12c0 .5.1 1 .3 1.4L7 15V6h10V2.5H6z"/>
          <path fill="#EA4335" d="M18 2.5h-1V6h4.5V6c0-1.9-1.6-3.5-3.5-3.5z"/>
          <path fill="#FBBC04" d="M2.5 18c0 1.9 1.6 3.5 3.5 3.5h1V17H2.8c-.2.3-.3.7-.3 1z"/>
          <path fill="#34A853" d="M18 21.5c1.9 0 3.5-1.6 3.5-3.5V6h-4.5v15.5h1z"/>
          {/* Central Blue '31' */}
          <text x="12" y="16.2" fill="#1A73E8" fontSize="9.5" fontWeight="700" fontFamily="sans-serif" textAnchor="middle">
            31
          </text>
        </svg>
      );

    case 'google-docs':
      return (
        <svg viewBox="0 0 192 192" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M148 180H44a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16h76l44 44v108a16 16 0 0 1-16 16z"/>
          <path fill="#A1C2FA" d="M120 12v44h44"/>
          <path fill="#1A73E8" d="M120 56l44 44v-44z" opacity="0.15"/>
          <path fill="#FFF" d="M54 84h84v10H54zm0 24h84v10H54zm0 24h56v10H54z"/>
        </svg>
      );

    case 'google-slides':
      return (
        <svg viewBox="0 0 192 192" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#F4B400" d="M148 180H44a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16h76l44 44v108a16 16 0 0 1-16 16z"/>
          <path fill="#FFE082" d="M120 12v44h44"/>
          <path fill="#F29900" d="M120 56l44 44v-44z" opacity="0.15"/>
          <path fill="#FFF" d="M54 74h84v66H54z"/>
          <path fill="#F4B400" d="M62 82h68v50H62z"/>
        </svg>
      );

    case 'google-tasks':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <circle cx="12" cy="12" r="10" fill="#4285F4"/>
          <path fill="#FFF" d="M9.8 15.6l-3.2-3.2 1.4-1.4 1.8 1.8 5.6-5.6 1.4 1.4z"/>
          <circle cx="17.5" cy="6.5" r="2" fill="#FBBC04"/>
        </svg>
      );

    case 'google-chat':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#00AC47" d="M18 3H6C4.34 3 3 4.34 3 6v8c0 1.66 1.34 3 3 3h1.5v3.5L12 17h6c1.66 0 3-1.34 3-3V6c0-1.66-1.34-3-3-3z"/>
          <path fill="#00832D" d="M15 7H9c-1.1 0-2 .9-2 2v4c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2z"/>
          <circle cx="10" cy="11" r="1.1" fill="#FFF"/>
          <circle cx="12" cy="11" r="1.1" fill="#FFF"/>
          <circle cx="14" cy="11" r="1.1" fill="#FFF"/>
        </svg>
      );

    case 'google-forms':
      return (
        <svg viewBox="0 0 192 192" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#7248B9" d="M148 180H44a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16h76l44 44v108a16 16 0 0 1-16 16z"/>
          <path fill="#B39DDB" d="M120 12v44h44"/>
          <path fill="#5E35B1" d="M120 56l44 44v-44z" opacity="0.15"/>
          <circle cx="62" cy="88" r="6" fill="#FFF"/>
          <path fill="#FFF" d="M78 84h58v8H78z"/>
          <circle cx="62" cy="116" r="6" fill="#FFF"/>
          <path fill="#FFF" d="M78 112h58v8H78z"/>
          <circle cx="62" cy="144" r="6" fill="#FFF"/>
          <path fill="#FFF" d="M78 140h58v8H78z"/>
        </svg>
      );

    case 'google-keep':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <rect x="3" y="2" width="18" height="20" rx="3" fill="#FFBB00"/>
          <path fill="#FFF" d="M12 5.5a4.5 4.5 0 0 0-4.5 4.5c0 1.8 1.1 3.4 2.7 4.1v1.9c0 .3.2.5.5.5h2.6c.3 0 .5-.2.5-.5v-1.9c1.6-.7 2.7-2.3 2.7-4.1a4.5 4.5 0 0 0-4.5-4.5zm-1.3 12h2.6v1.2h-2.6z"/>
          <path fill="#FFE082" d="M12 7a3 3 0 0 0-3 3c0 1.2.7 2.3 1.8 2.8v1.2h2.4v-1.2c1.1-.5 1.8-1.6 1.8-2.8a3 3 0 0 0-3-3z"/>
        </svg>
      );

    case 'google-meet':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <rect x="2.5" y="5.5" width="13" height="13" rx="3" fill="#00AC47"/>
          <path fill="#00832D" d="M15.5 10l5-3.5v11l-5-3.5z"/>
          <path fill="#FFBA00" d="M13 5.5H5.5c-1.4 0-2.5 1.1-2.5 2.5v2l5.5 4 4.5-4V8c0-1.4-1.1-2.5-2.5-2.5z" opacity="0.3"/>
          <path fill="#2684FC" d="M15.5 12l5 3.5v-7z"/>
          <path fill="#EA4335" d="M20.5 8.5l-5 3.5 5 3.5V8.5z" opacity="0.3"/>
        </svg>
      );

    case 'google-contacts':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M19 3H5C3.9 3 3 3.9 3 5v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>
          <circle cx="12" cy="9.5" r="3.2" fill="#FFF"/>
          <path fill="#FFF" d="M6 18c0-2.3 2.7-4.2 6-4.2s6 1.9 6 4.2H6z"/>
          <path fill="#FBBC04" d="M21 7v3h-1.5V7H21z"/>
          <path fill="#34A853" d="M21 11v3h-1.5v-3H21z"/>
          <path fill="#EA4335" d="M21 15v3h-1.5v-3H21z"/>
        </svg>
      );

    case 'google-picker':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M19.5 5H4.5C3.67 5 3 5.67 3 6.5v11c0 .83.67 1.5 1.5 1.5h15c.83 0 1.5-.67 1.5-1.5v-11c0-.83-.67-1.5-1.5-1.5z"/>
          <path fill="#34A853" d="M11 11l-3 3h2v4h2v-4h2l-3-3z"/>
          <circle cx="16.5" cy="14.5" r="2.5" fill="#FBBC04"/>
          <circle cx="7.5" cy="8.5" r="1.5" fill="#EA4335"/>
        </svg>
      );

    case 'google-classroom':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <rect x="2" y="3" width="20" height="16" rx="2" fill="#0F9D58"/>
          <rect x="3.5" y="4.5" width="17" height="13" rx="1" fill="#F4B400"/>
          <rect x="4.5" y="5.5" width="15" height="11" rx="0.5" fill="#0F9D58"/>
          <circle cx="12" cy="9.5" r="1.8" fill="#FFF"/>
          <path fill="#FFF" d="M8.5 14.5c0-1.4 1.6-2.5 3.5-2.5s3.5 1.1 3.5 2.5v.5h-7v-.5z"/>
          <circle cx="7" cy="10.5" r="1.3" fill="#E0E0E0"/>
          <path fill="#E0E0E0" d="M4.5 14.5c0-1 1.1-1.8 2.5-1.8.4 0 .7.1 1 .2v1.6H4.5z"/>
          <circle cx="17" cy="10.5" r="1.3" fill="#E0E0E0"/>
          <path fill="#E0E0E0" d="M19.5 14.5c0-1-1.1-1.8-2.5-1.8-.4 0-.7.1-1 .2v1.6h3.5z"/>
        </svg>
      );

    case 'cloud-sql':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M12 2C6.48 2 2 4.01 2 6.5v11C2 19.99 6.48 22 12 22s10-2.01 10-4.5v-11C22 4.01 17.52 2 12 2zm0 3c4.41 0 8 1.34 8 2.5S16.41 10 12 10 4 8.66 4 7.5 7.59 5 12 5zm8 6.5c0 1.16-3.59 2.5-8 2.5s-8-1.34-8-2.5V8.88c1.97 1.05 4.88 1.62 8 1.62s6.03-.57 8-1.62v2.62zm0 5.5c0 1.16-3.59 2.5-8 2.5s-8-1.34-8-2.5v-2.62c1.97 1.05 4.88 1.62 8 1.62s6.03-.57 8-1.62V17z"/>
          <path fill="#34A853" d="M15 14h5v2h-5z"/>
          <path fill="#FBBC04" d="M17 11h3v2h-3z"/>
        </svg>
      );

    case 'google-maps':
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#4285F4" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          <circle cx="12" cy="9" r="2.8" fill="#FFF"/>
          <path fill="#EA4335" d="M12 2C8.13 2 5 5.13 5 9c0 2.37 1.43 5.43 3.5 8.5L12 2v-0z"/>
          <path fill="#34A853" d="M12 22s7-7.75 7-13c0-.7-.1-1.38-.28-2.03L12 22z"/>
          <path fill="#FBBC04" d="M18.72 6.97C17.3 3.96 14.85 2 12 2v7l6.72-2.03z"/>
        </svg>
      );

    case 'google-auth':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      );
  }
};
