import { useState, useRef, useEffect } from 'react';
import { SmartphoneIcon, DownloadIcon, XIcon, AndroidIcon, AppleIcon } from './Icons';

export const AppDownloadButton = ({
  className = '',
  buttonStyle = {},
  align = 'right'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className={`app-dl-wrapper ${className}`} ref={containerRef} style={buttonStyle}>
      <button
        type="button"
        className="app-dl-trigger"
        onClick={() => setIsOpen(!isOpen)}
        title="Download Mobile App"
        aria-label="Download MyDeepWork Mobile App"
        aria-expanded={isOpen}
      >
        <SmartphoneIcon size={16} className="app-dl-icon" />
        <span className="app-dl-label">Get App</span>
        <span className="app-dl-badge">v1.2.2</span>
      </button>

      {isOpen && (
        <div className={`app-dl-popover ${align === 'left' ? 'align-left' : 'align-right'}`}>
          <div className="app-dl-header">
            <div className="app-dl-title-group">
              <span className="app-dl-header-icon" aria-hidden="true">📱</span>
              <div>
                <h4 className="app-dl-title">Download MyDeepWork</h4>
                <p className="app-dl-subtitle">Sync your workspace on your mobile devices</p>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn app-dl-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close"
            >
              <XIcon size={16} />
            </button>
          </div>

          <div className="app-dl-cards">
            {/* Android APK Card */}
            <div className="app-dl-card android-card">
              <div className="app-dl-card-left">
                <div className="app-dl-platform-icon android">
                  <AndroidIcon size={22} />
                </div>
                <div className="app-dl-platform-meta">
                  <div className="app-dl-platform-name">
                    <strong>Android</strong>
                    <span className="app-dl-ver-chip">v1.2.2</span>
                  </div>
                  <span className="app-dl-platform-desc">Direct APK • Android 7.0+</span>
                </div>
              </div>

              <a
                href="https://mydeepwork.in/downloads/MyDeepWork.apk"
                download="MyDeepWork.apk"
                className="app-dl-btn-android"
                onClick={() => {
                  // Keep open briefly so user sees the download initiated
                  setTimeout(() => setIsOpen(false), 800);
                }}
              >
                <DownloadIcon size={16} />
                <span>Download APK</span>
              </a>
            </div>

            {/* iOS Coming Soon Card */}
            <div className="app-dl-card ios-card">
              <div className="app-dl-card-left">
                <div className="app-dl-platform-icon ios">
                  <AppleIcon size={22} />
                </div>
                <div className="app-dl-platform-meta">
                  <div className="app-dl-platform-name">
                    <strong>iOS / iPhone</strong>
                  </div>
                  <span className="app-dl-platform-desc">App Store release in review</span>
                </div>
              </div>

              <div className="app-dl-coming-soon-badge">
                Coming Soon
              </div>
            </div>
          </div>

          <div className="app-dl-footer">
            <span className="app-dl-tip-icon">💡</span>
            <span>After downloading the APK, tap it in your notifications or Downloads folder to install.</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppDownloadButton;
