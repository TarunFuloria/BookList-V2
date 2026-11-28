import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { OnlinePresenceModal } from './OnlinePresenceModal';

export const OnlineStatusIndicator = ({ className = '' }) => {
  const { isWsConnected, onlineUsers, session, ui, setUi, showToast } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef(null);
  const onlineCount = onlineUsers?.size || 1;

  // ALL users can open the who's-online popover
  const isPopoverOpen = isOpen || Boolean(ui?.onlineModal);

  const handleClose = () => {
    setIsOpen(false);
    if (ui?.onlineModal) {
      setUi(prev => ({ ...prev, onlineModal: false }));
    }
  };

  const handleToggle = () => {
    if (isPopoverOpen) {
      handleClose();
    } else {
      setIsOpen(true);
    }
  };

  // Close popover on click outside or escape key
  useEffect(() => {
    if (!isPopoverOpen) return;
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        handleClose();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPopoverOpen]);

  const tooltip = isWsConnected
    ? (onlineCount > 1
        ? `${onlineCount} users online now · Click to see who's online`
        : 'Realtime sync connected · You are online')
    : 'Connecting to realtime server…';

  return (
    <div className="notion-online-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`notion-online-status ${isWsConnected ? 'is-connected' : 'is-connecting'} ${isPopoverOpen ? 'is-active' : ''} ${className}`}
        onClick={handleToggle}
        title={tooltip}
        aria-label={tooltip}
        aria-expanded={isPopoverOpen}
      >
        <span className={`notion-status-dot ${isWsConnected ? 'online' : 'offline'}`} />
        <span className="notion-status-label">
          {isWsConnected ? 'Online' : 'Connecting…'}
        </span>
        {isWsConnected && onlineCount > 1 && (
          <span className="notion-status-count" title={`${onlineCount} users online`}>
            {onlineCount}
          </span>
        )}
      </button>

      {isPopoverOpen && (
        <OnlinePresenceModal onClose={handleClose} />
      )}
    </div>
  );
};
