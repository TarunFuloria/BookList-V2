import React from 'react';

/**
 * Reusable Modern Skeleton Loaders
 * Designed to seamlessly blend with dark/light mode themes and custom accent colors.
 */

// Shimmer box primitive
export const SkeletonBox = ({
  width = '100%',
  height = '16px',
  borderRadius = '8px',
  className = '',
  style = {}
}) => (
  <div
    className={`skeleton-box ${className}`}
    style={{
      width,
      height,
      borderRadius,
      ...style
    }}
    aria-hidden="true"
  />
);

// Todo list skeleton
export const TodoSkeletonItem = ({ titleWidth = '65%', subWidth = '30%' }) => (
  <div className="skeleton-todo-row" aria-hidden="true">
    <div className="skeleton-todo-check">
      <SkeletonBox width="26px" height="26px" borderRadius="8px" />
    </div>
    <div className="skeleton-todo-main">
      <SkeletonBox width={titleWidth} height="18px" borderRadius="6px" />
      <SkeletonBox width={subWidth} height="11px" borderRadius="4px" style={{ marginTop: '6px' }} />
    </div>
    <div className="skeleton-todo-side">
      <SkeletonBox width="28px" height="28px" borderRadius="8px" />
    </div>
  </div>
);

export const TodoSkeletonList = ({ count = 5 }) => {
  const widths = [
    { title: '72%', sub: '28%' },
    { title: '48%', sub: '20%' },
    { title: '85%', sub: '35%' },
    { title: '60%', sub: '24%' },
    { title: '52%', sub: '30%' }
  ];
  return (
    <div className="skeleton-todo-list" aria-label="Loading todos" role="status">
      {Array.from({ length: count }).map((_, i) => {
        const w = widths[i % widths.length];
        return <TodoSkeletonItem key={i} titleWidth={w.title} subWidth={w.sub} />;
      })}
    </div>
  );
};

// Note view skeleton
export const NoteEditorSkeleton = () => (
  <div className="skeleton-note-editor" aria-label="Loading note" role="status">
    <div className="skeleton-note-head">
      <SkeletonBox width="55%" height="34px" borderRadius="10px" />
      <SkeletonBox width="140px" height="14px" borderRadius="6px" style={{ marginTop: '12px' }} />
    </div>
    <div className="skeleton-note-toolbar">
      {Array.from({ length: 8 }).map((_, i) => (
        <SkeletonBox key={i} width="32px" height="32px" borderRadius="8px" />
      ))}
    </div>
    <div className="skeleton-note-body">
      <SkeletonBox width="94%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="88%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="92%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="64%" height="16px" borderRadius="5px" style={{ marginBottom: '24px' }} />

      <SkeletonBox width="40%" height="24px" borderRadius="8px" style={{ marginBottom: '14px' }} />
      <SkeletonBox width="96%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="82%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="75%" height="16px" borderRadius="5px" style={{ marginBottom: '12px' }} />
      <SkeletonBox width="50%" height="16px" borderRadius="5px" />
    </div>
  </div>
);

// Active Devices & Sessions skeleton
export const SessionCardSkeleton = () => (
  <div className="skeleton-session-card" aria-hidden="true">
    <SkeletonBox width="44px" height="44px" borderRadius="12px" style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <SkeletonBox width="140px" height="16px" borderRadius="6px" />
      <SkeletonBox width="95px" height="12px" borderRadius="4px" style={{ marginTop: '7px' }} />
    </div>
    <SkeletonBox width="82px" height="32px" borderRadius="999px" style={{ flexShrink: 0 }} />
  </div>
);

export const SessionsSkeleton = ({ count = 2 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} aria-label="Loading active devices" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <SessionCardSkeleton key={i} />
    ))}
  </div>
);

// Online Teammates skeleton
export const OnlineTeammateSkeleton = () => (
  <div className="skeleton-teammate-row" aria-hidden="true">
    <SkeletonBox width="38px" height="38px" borderRadius="50%" style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <SkeletonBox width="110px" height="15px" borderRadius="5px" />
      <SkeletonBox width="70px" height="11px" borderRadius="4px" style={{ marginTop: '5px' }} />
    </div>
    <SkeletonBox width="65px" height="22px" borderRadius="999px" style={{ flexShrink: 0 }} />
  </div>
);

export const OnlinePresenceSkeleton = ({ count = 4 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }} aria-label="Loading teammates" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <OnlineTeammateSkeleton key={i} />
    ))}
  </div>
);

// Admin Table Skeletons
export const AdminUserSkeleton = () => (
  <div className="skeleton-admin-user" aria-hidden="true">
    <SkeletonBox width="42px" height="42px" borderRadius="50%" style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <SkeletonBox width="130px" height="16px" borderRadius="5px" />
      <SkeletonBox width="85px" height="12px" borderRadius="4px" style={{ marginTop: '6px' }} />
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <SkeletonBox width="60px" height="28px" borderRadius="8px" />
      <SkeletonBox width="34px" height="34px" borderRadius="8px" />
      <SkeletonBox width="34px" height="34px" borderRadius="8px" />
    </div>
  </div>
);

export const AdminUserSkeletonList = ({ count = 4 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }} aria-label="Loading users" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <AdminUserSkeleton key={i} />
    ))}
  </div>
);

export const AdminLogSkeleton = () => (
  <div className="skeleton-admin-log" aria-hidden="true">
    <SkeletonBox width="34px" height="34px" borderRadius="10px" style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
        <SkeletonBox width="70px" height="13px" borderRadius="4px" />
        <SkeletonBox width="90px" height="13px" borderRadius="4px" />
      </div>
      <SkeletonBox width="75%" height="15px" borderRadius="5px" />
    </div>
    <SkeletonBox width="50px" height="24px" borderRadius="6px" style={{ flexShrink: 0 }} />
  </div>
);

export const AdminLogSkeletonList = ({ count = 5 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }} aria-label="Loading activity logs" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <AdminLogSkeleton key={i} />
    ))}
  </div>
);

export const AdminBackupSkeleton = () => (
  <div className="skeleton-admin-backup" aria-hidden="true">
    <SkeletonBox width="36px" height="36px" borderRadius="10px" style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <SkeletonBox width="140px" height="16px" borderRadius="5px" />
      <SkeletonBox width="100px" height="12px" borderRadius="4px" style={{ marginTop: '5px' }} />
    </div>
    <div style={{ display: 'flex', gap: '6px' }}>
      <SkeletonBox width="75px" height="32px" borderRadius="8px" />
      <SkeletonBox width="34px" height="32px" borderRadius="8px" />
    </div>
  </div>
);

export const AdminBackupSkeletonList = ({ count = 3 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }} aria-label="Loading backups" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <AdminBackupSkeleton key={i} />
    ))}
  </div>
);

export const AdminQuerySkeleton = () => (
  <div className="skeleton-admin-query" aria-hidden="true">
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <SkeletonBox width="36px" height="36px" borderRadius="50%" />
        <div>
          <SkeletonBox width="120px" height="16px" borderRadius="5px" />
          <SkeletonBox width="80px" height="12px" borderRadius="4px" style={{ marginTop: '4px' }} />
        </div>
      </div>
      <SkeletonBox width="70px" height="24px" borderRadius="999px" />
    </div>
    <SkeletonBox width="90%" height="14px" borderRadius="4px" style={{ marginBottom: '6px' }} />
    <SkeletonBox width="60%" height="14px" borderRadius="4px" style={{ marginBottom: '12px' }} />
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
      <SkeletonBox width="80px" height="32px" borderRadius="8px" />
      <SkeletonBox width="100px" height="32px" borderRadius="8px" />
    </div>
  </div>
);

export const AdminQuerySkeletonList = ({ count = 3 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }} aria-label="Loading reset queries" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <AdminQuerySkeleton key={i} />
    ))}
  </div>
);

// CRM Skeletons
export const CrmKanbanSkeleton = () => (
  <div className="skeleton-crm-kanban" aria-label="Loading CRM pipeline" role="status">
    {Array.from({ length: 4 }).map((_, col) => (
      <div key={col} className="skeleton-crm-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <SkeletonBox width="90px" height="18px" borderRadius="6px" />
          <SkeletonBox width="26px" height="20px" borderRadius="999px" />
        </div>
        {Array.from({ length: col % 2 === 0 ? 3 : 2 }).map((_, card) => (
          <div key={card} className="skeleton-crm-card">
            <SkeletonBox width="70%" height="16px" borderRadius="5px" style={{ marginBottom: '8px' }} />
            <SkeletonBox width="50%" height="12px" borderRadius="4px" style={{ marginBottom: '12px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <SkeletonBox width="65px" height="18px" borderRadius="999px" />
              <SkeletonBox width="45px" height="12px" borderRadius="4px" />
            </div>
          </div>
        ))}
      </div>
    ))}
  </div>
);

export const CrmTableSkeleton = ({ rows = 6 }) => (
  <div className="skeleton-crm-table" aria-label="Loading CRM members" role="status">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="skeleton-crm-table-row">
        <SkeletonBox width="34px" height="34px" borderRadius="50%" style={{ flexShrink: 0 }} />
        <div style={{ flex: '1 1 180px', minWidth: '120px' }}>
          <SkeletonBox width="70%" height="15px" borderRadius="5px" />
          <SkeletonBox width="45%" height="11px" borderRadius="4px" style={{ marginTop: '5px' }} />
        </div>
        <SkeletonBox width="80px" height="22px" borderRadius="999px" style={{ flexShrink: 0 }} />
        <SkeletonBox width="90px" height="13px" borderRadius="4px" style={{ flexShrink: 0 }} />
        <SkeletonBox width="60px" height="26px" borderRadius="6px" style={{ flexShrink: 0 }} />
      </div>
    ))}
  </div>
);

// Sidebar items skeleton (lists or notes)
export const SidebarItemsSkeleton = ({ count = 4 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '6px 8px' }} aria-label="Loading sidebar items" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="skeleton-sidebar-item">
        <SkeletonBox width="20px" height="20px" borderRadius="5px" style={{ flexShrink: 0 }} />
        <SkeletonBox width={`${55 + (i * 12) % 35}%`} height="15px" borderRadius="5px" style={{ flex: 1 }} />
        <SkeletonBox width="22px" height="16px" borderRadius="999px" style={{ flexShrink: 0 }} />
      </div>
    ))}
  </div>
);
