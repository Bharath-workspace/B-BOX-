import React from 'react';

interface LogoProps {
  className?: string;
}

const Logo: React.FC<LogoProps> = React.memo(({ className = "" }) => {
  return (
    <span className={`${className} font-medium text-blue-600 whitespace-nowrap tracking-tight`}>
      B BOX
    </span>
  );
});

export default Logo;
