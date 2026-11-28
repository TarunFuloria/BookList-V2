import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  Linking,
  RefreshControl,
  Dimensions
} from 'react-native';
import { Haptics } from '../utils/haptics';
import {
  Users,
  Search,
  MessageCircle,
  Phone,
  Mail,
  Calendar,
  Clock,
  Plus,
  RefreshCw,
  LayoutGrid,
  List as ListIcon,
  X,
  FileText
} from 'lucide-react-native';
import { LinkedinIcon } from '../components/LinkedinIcon';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { Avatar } from '../components/Avatar';
import { CrmMemberModal } from '../components/CrmMemberModal';
import {
  PLANS,
  LABELS,
  crmMatches,
  timeLeft,
  fmtDate,
  nextFollowUp,
  dueInfo,
  waLink,
  normLinkedIn
} from '../utils/constants';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const COLUMN_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 320);

export const CrmScreen = () => {
  const { colors, crmMembers, crmLoading, fetchCrm } = useApp();

  // Search & Filter & View state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'expiring' | 'due' | 'expired' | plan | label | 'none'
  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'list'

  // Modal State
  const [selectedMember, setSelectedMember] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [initialPlanForNew, setInitialPlanForNew] = useState(PLANS[0]);

  // Counts calculations
  const soonCount = useMemo(
    () => (crmMembers || []).filter(m => crmMatches(m, 'expiring')).length,
    [crmMembers]
  );
  const dueCount = useMemo(
    () => (crmMembers || []).filter(m => crmMatches(m, 'due')).length,
    [crmMembers]
  );
  const expiredCount = useMemo(
    () => (crmMembers || []).filter(m => crmMatches(m, 'expired')).length,
    [crmMembers]
  );

  // Filter chips definitions with live counts
  const filterChips = useMemo(() => {
    const list = [
      { key: 'all', label: 'All members', count: crmMembers.length },
      { key: 'expiring', label: 'Expiring in 30d', count: soonCount },
      { key: 'due', label: 'Follow-ups due', count: dueCount },
      { key: 'expired', label: 'Expired', count: expiredCount }
    ];

    // Labels
    Object.entries(LABELS).forEach(([k, meta]) => {
      const count = crmMembers.filter(m => m.label === k).length;
      list.push({ key: k, label: meta.avatar, count, color: meta.color });
    });

    const noLabelCount = crmMembers.filter(m => !m.label).length;
    list.push({ key: 'none', label: 'No label', count: noLabelCount });

    // Plans
    PLANS.forEach(p => {
      const count = crmMembers.filter(m => m.plan === p).length;
      list.push({ key: p, label: p, count });
    });

    return list;
  }, [crmMembers, soonCount, dueCount, expiredCount]);

  // Filtered members by search query and active filter
  const filteredMembers = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    return (crmMembers || []).filter(m => {
      if (!crmMatches(m, activeFilter)) return false;
      if (!q) return true;
      const nameMatch = (m.name || '').toLowerCase().includes(q);
      const mobileMatch = qDigits && (m.mobile || '').replace(/\D/g, '').includes(qDigits);
      const emailMatch = m.email && m.email.toLowerCase().includes(q);
      const commentMatch = m.comment && m.comment.toLowerCase().includes(q);
      return nameMatch || mobileMatch || emailMatch || commentMatch;
    }).sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999') || (a.name || '').localeCompare(b.name || ''));
  }, [crmMembers, activeFilter, searchQuery]);

  // Quick action launchers
  const handleOpenWhatsApp = (mobile) => {
    const link = waLink(mobile);
    if (link) Linking.openURL(link).catch(() => {});
  };

  const handleCall = (mobile) => {
    if (!mobile) return;
    const clean = mobile.replace(/[^0-9+]/g, '');
    Linking.openURL(`tel:${clean}`).catch(() => {});
  };

  const handleEmail = (email) => {
    if (!email) return;
    Linking.openURL(`mailto:${email.trim()}`).catch(() => {});
  };

  const handleLinkedIn = (linkedin) => {
    const u = normLinkedIn(linkedin);
    if (u) Linking.openURL(u).catch(() => {});
  };

  // Open modal for editing existing member
  const handleEditMember = (member) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedMember(member);
    setInitialPlanForNew(member.plan || PLANS[0]);
    setModalVisible(true);
  };

  // Open modal for adding new member
  const handleAddNewMember = (targetPlan = PLANS[0]) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedMember(null);
    setInitialPlanForNew(targetPlan);
    setModalVisible(true);
  };

  // Render individual member card
  const renderMemberCard = (m) => {
    const L = LABELS[m.label];
    const tl = timeLeft(m.end);
    const nf = dueInfo(nextFollowUp(m));

    return (
      <TouchableOpacity
        key={m.id || m._id}
        style={[
          styles.memberCard,
          {
            backgroundColor: colors.panel,
            borderColor: L ? `${L.color}60` : colors.line
          }
        ]}
        onPress={() => handleEditMember(m)}
        activeOpacity={0.8}
      >
        {/* Archetype Label Banner */}
        {L && (
          <View style={[styles.archetypeBand, { backgroundColor: `${L.color}15`, borderBottomColor: `${L.color}35` }]}>
            <View style={[styles.archetypeDot, { backgroundColor: L.color }]} />
            <Text style={[styles.archetypeBandTitle, { color: L.color }]}>{L.avatar}</Text>
            <Text style={[styles.archetypeBandStage, { color: colors.muted }]}>· {L.stage}</Text>
          </View>
        )}

        {/* Card Header: Avatar, Name, Mobile, Quick Actions */}
        <View style={styles.cardHeader}>
          <Avatar
            photo={m.photo}
            name={m.name || 'U'}
            size={42}
            backgroundColor={colors.soft}
            textColor={colors.ink}
          />

          <View style={styles.cardHeaderInfo}>
            <Text style={[styles.cardMemberName, { color: colors.ink }]} numberOfLines={1}>
              {m.name || 'Unnamed'}
            </Text>
            {m.mobile ? (
              <Text style={[styles.cardMemberMobile, { color: colors.muted }]} numberOfLines={1}>
                {m.mobile}
              </Text>
            ) : null}
          </View>

          {/* Quick Contact Icons */}
          <View style={styles.cardActionIcons}>
            {m.mobile ? (
              <TouchableOpacity
                style={[styles.miniActionBtn, { backgroundColor: 'rgba(37, 211, 102, 0.15)' }]}
                onPress={() => handleOpenWhatsApp(m.mobile)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <MessageCircle size={15} color="#25D366" />
              </TouchableOpacity>
            ) : null}

            {m.mobile ? (
              <TouchableOpacity
                style={[styles.miniActionBtn, { backgroundColor: colors.soft }]}
                onPress={() => handleCall(m.mobile)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Phone size={14} color={colors.ink} />
              </TouchableOpacity>
            ) : null}

            {m.email ? (
              <TouchableOpacity
                style={[styles.miniActionBtn, { backgroundColor: colors.soft }]}
                onPress={() => handleEmail(m.email)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Mail size={14} color={colors.ink} />
              </TouchableOpacity>
            ) : null}

            {m.linkedin ? (
              <TouchableOpacity
                style={[styles.miniActionBtn, { backgroundColor: 'rgba(10, 102, 194, 0.15)' }]}
                onPress={() => handleLinkedIn(m.linkedin)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <LinkedinIcon size={14} color="#0A66C2" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Keywords Sub-tags */}
        {L && Array.isArray(L.keywords) && L.keywords.length > 0 && (
          <View style={styles.keywordsRow}>
            {L.keywords.map((kw, i) => (
              <View key={i} style={[styles.kwPill, { backgroundColor: colors.soft }]}>
                <Text style={[styles.kwText, { color: colors.muted }]}>{kw}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Expiry & Follow-up Badges */}
        <View style={styles.cardBadgesRow}>
          {m.end ? (
            <Text style={[styles.expiryText, { color: colors.muted }]}>
              Expires on <Text style={{ fontWeight: '600', color: colors.ink }}>{fmtDate(m.end)}</Text>
            </Text>
          ) : (
            <Text style={[styles.expiryText, { color: colors.muted }]}>No end date</Text>
          )}

          {tl && (
            <View
              style={[
                styles.statusTagPill,
                {
                  backgroundColor: tl.status === 'expired' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                  borderColor: tl.status === 'expired' ? '#EF4444' : '#10B981'
                }
              ]}
            >
              <Text
                style={[
                  styles.statusTagText,
                  { color: tl.status === 'expired' ? '#EF4444' : '#10B981' }
                ]}
              >
                {tl.label}
              </Text>
            </View>
          )}
        </View>

        {/* Follow-up reminder if due or scheduled */}
        {nf && (
          <View style={[styles.followUpReminder, { backgroundColor: nf.status === 'expired' ? 'rgba(239, 68, 68, 0.1)' : colors.soft }]}>
            <Calendar size={13} color={nf.status === 'expired' ? '#EF4444' : colors.accent} />
            <Text
              style={[
                styles.followUpReminderText,
                { color: nf.status === 'expired' ? '#EF4444' : colors.ink }
              ]}
              numberOfLines={1}
            >
              {nf.label}
            </Text>
          </View>
        )}

        {/* Session Count Summary if recorded */}
        {Boolean(m.sessionCount || (m.sessions && m.sessions.length)) && (
          <View style={styles.sessionSummaryRow}>
            <FileText size={12} color={colors.muted} />
            <Text style={[styles.sessionSummaryText, { color: colors.muted }]}>
              {m.lastSession ? `Last session ${fmtDate(m.lastSession)} · ` : ''}
              {m.sessionCount || m.sessions?.length} session note{(m.sessionCount || m.sessions?.length) === 1 ? '' : 's'}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  // Filter plans to display in Kanban
  const plansToShow = useMemo(() => {
    if (PLANS.includes(activeFilter)) {
      return [activeFilter];
    }
    return PLANS;
  }, [activeFilter]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <AppHeader
        title="CRM"
        subtitle={`${crmMembers.length} members · ${soonCount} expiring soon · ${dueCount} follow-ups due`}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.addMemberBtn, { backgroundColor: colors.accent }]}
              onPress={() => handleAddNewMember(PLANS.includes(activeFilter) ? activeFilter : PLANS[0])}
              activeOpacity={0.8}
            >
              <Plus size={15} color={colors.accentInk} />
              <Text style={[styles.addMemberBtnText, { color: colors.accentInk }]}>Add Member</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerRefreshBtn, { backgroundColor: colors.soft }]}
              onPress={fetchCrm}
              activeOpacity={0.7}
            >
              <RefreshCw size={15} color={colors.ink} />
            </TouchableOpacity>
          </View>
        }
      />

      {/* Search Bar & View Mode Switcher */}
      <View style={[styles.toolsBar, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.soft }]}>
          <Search size={16} color={colors.muted} />
          <TextInput
            style={[styles.searchInput, { color: colors.ink }]}
            placeholder="Search name, mobile or email"
            placeholderTextColor={colors.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={15} color={colors.muted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Kanban vs List Switcher */}
        <View style={[styles.viewSwitcher, { backgroundColor: colors.soft }]}>
          <TouchableOpacity
            style={[
              styles.viewToggleBtn,
              viewMode === 'kanban' && { backgroundColor: colors.panel, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, elevation: 1 }
            ]}
            onPress={() => setViewMode('kanban')}
          >
            <LayoutGrid size={15} color={viewMode === 'kanban' ? colors.accent : colors.muted} />
            <Text
              style={[
                styles.viewToggleText,
                { color: viewMode === 'kanban' ? colors.ink : colors.muted },
                viewMode === 'kanban' && { fontWeight: '700' }
              ]}
            >
              Kanban
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.viewToggleBtn,
              viewMode === 'list' && { backgroundColor: colors.panel, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, elevation: 1 }
            ]}
            onPress={() => setViewMode('list')}
          >
            <ListIcon size={15} color={viewMode === 'list' ? colors.accent : colors.muted} />
            <Text
              style={[
                styles.viewToggleText,
                { color: viewMode === 'list' ? colors.ink : colors.muted },
                viewMode === 'list' && { fontWeight: '700' }
              ]}
            >
              List
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter Chips Horizontal Scroller */}
      <View style={[styles.chipsBar, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScrollContent}
        >
          {filterChips.map(f => {
            const isSelected = activeFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isSelected ? colors.soft : 'transparent',
                    borderColor: isSelected ? colors.accent : colors.line
                  }
                ]}
                onPress={() => {
                  try {
                    Haptics.selectionAsync();
                  } catch {}
                  setActiveFilter(f.key);
                }}
              >
                {f.color && <View style={[styles.chipColorDot, { backgroundColor: f.color }]} />}
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isSelected ? colors.accent : colors.muted },
                    isSelected && { fontWeight: '700' }
                  ]}
                >
                  {f.label}
                </Text>
                <View
                  style={[
                    styles.chipCountBadge,
                    { backgroundColor: isSelected ? colors.accent : colors.soft }
                  ]}
                >
                  <Text
                    style={[
                      styles.chipCountText,
                      { color: isSelected ? colors.accentInk : colors.muted }
                    ]}
                  >
                    {f.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content: Kanban Board vs List View */}
      {viewMode === 'kanban' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.kanbanScroll}
          contentContainerStyle={styles.kanbanContent}
          refreshControl={
            <RefreshControl
              refreshing={crmLoading}
              onRefresh={fetchCrm}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        >
          {plansToShow.map(p => {
            const planMembers = filteredMembers.filter(m => m.plan === p);

            return (
              <View
                key={p}
                style={[
                  styles.kanbanColumn,
                  { backgroundColor: colors.panel, borderColor: colors.line }
                ]}
              >
                {/* Column Header */}
                <View style={[styles.columnHeader, { borderBottomColor: colors.line }]}>
                  <Text style={[styles.columnTitle, { color: colors.ink }]}>{p}</Text>
                  <View style={[styles.columnCountPill, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.columnCountText, { color: colors.ink }]}>
                      {planMembers.length}
                    </Text>
                  </View>
                </View>

                {/* Column Cards */}
                <ScrollView
                  style={styles.columnScroll}
                  contentContainerStyle={styles.columnScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  {planMembers.length === 0 ? (
                    <View style={styles.columnEmptyWrap}>
                      <Text style={[styles.columnEmptyText, { color: colors.muted }]}>
                        No members in {p}
                      </Text>
                    </View>
                  ) : (
                    planMembers.map(m => renderMemberCard(m))
                  )}
                </ScrollView>

                {/* Column Footer: + Add to <Plan> */}
                <TouchableOpacity
                  style={[styles.columnFooterBtn, { borderTopColor: colors.line }]}
                  onPress={() => handleAddNewMember(p)}
                  activeOpacity={0.7}
                >
                  <Plus size={14} color={colors.accent} />
                  <Text style={[styles.columnFooterBtnText, { color: colors.accent }]}>
                    Add to {p}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <FlatList
          data={filteredMembers}
          keyExtractor={item => item.id || item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={crmLoading}
              onRefresh={fetchCrm}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Users size={44} color={colors.muted} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>No members found</Text>
              <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
                {searchQuery
                  ? 'Try clearing your search query.'
                  : 'No client profiles matching this filter.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => renderMemberCard(item)}
        />
      )}

      {/* Member Details & Session Notes Modal */}
      <CrmMemberModal
        visible={modalVisible}
        member={selectedMember}
        initialPlan={initialPlanForNew}
        onClose={() => {
          setModalVisible(false);
          setSelectedMember(null);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  addMemberBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  headerRefreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 12,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    height: '100%',
  },
  viewSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 12,
  },
  viewToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  viewToggleText: {
    fontSize: 12,
  },
  chipsBar: {
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  chipsScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipColorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  filterChipText: {
    fontSize: 12,
  },
  chipCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  chipCountText: {
    fontSize: 10,
    fontWeight: '700',
  },
  kanbanScroll: {
    flex: 1,
  },
  kanbanContent: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 12,
  },
  kanbanColumn: {
    width: COLUMN_WIDTH,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    maxHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  columnTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  columnCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  columnCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  columnScroll: {
    flex: 1,
  },
  columnScrollContent: {
    padding: 10,
    gap: 10,
  },
  columnEmptyWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columnEmptyText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  columnFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  columnFooterBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    padding: 14,
    gap: 12,
  },
  memberCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 12,
    gap: 10,
  },
  archetypeBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: -12,
    marginTop: -12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  archetypeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  archetypeBandTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  archetypeBandStage: {
    fontSize: 11,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardHeaderInfo: {
    flex: 1,
  },
  cardMemberName: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardMemberMobile: {
    fontSize: 12,
    marginTop: 2,
  },
  cardActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniActionBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keywordsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  kwPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  kwText: {
    fontSize: 10,
    fontWeight: '500',
  },
  cardBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  expiryText: {
    fontSize: 11,
    flex: 1,
  },
  statusTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  followUpReminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  followUpReminderText: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  sessionSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sessionSummaryText: {
    fontSize: 11,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 240,
  },
});
