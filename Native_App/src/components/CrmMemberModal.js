import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Haptics } from '../utils/haptics';
import {
  X,
  Camera,
  Calendar,
  Check,
  Trash2,
  Plus,
  Edit2,
  Clock,
  Sparkles,
  Phone,
  MessageCircle,
  Mail,
  FileText
} from 'lucide-react-native';
import { LinkedinIcon } from './LinkedinIcon';
import { useApp } from '../context/AppContext';
import { useKeyboard } from '../hooks/useKeyboard';
import { Avatar } from './Avatar';
import { DatePickerModal } from './DatePickerModal';
import {
  PLANS,
  SESSION_TYPES,
  LABELS,
  uid,
  parseYMD,
  today0,
  addMonths,
  ymd,
  fmtDate,
  timeLeft,
  waLink,
  normLinkedIn,
  resolvePhotoUrl
} from '../utils/constants';

export const CrmMemberModal = ({
  visible,
  member,
  initialPlan,
  onClose
}) => {
  const {
    colors,
    session,
    saveCrmMember,
    deleteCrmMember,
    saveCrmSession,
    deleteCrmSession,
    saveCrmFollowUp,
    toggleCrmFollowUp,
    deleteCrmFollowUp,
    showToast
  } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();

  const isEdit = Boolean(member && member.id);

  // Tab: 'details' | 'sessions'
  const [activeTab, setActiveTab] = useState('details');

  // Form State
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [plan, setPlan] = useState(PLANS[0]);
  const [label, setLabel] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState('');

  // DatePicker state
  const [datePickerField, setDatePickerField] = useState(null); // 'dob' | 'start' | 'end' | 'sessDate' | 'fuDate'

  // Photo URL input prompt state
  const [showPhotoUrlPrompt, setShowPhotoUrlPrompt] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  // Follow-up section state
  const [showAddFu, setShowAddFu] = useState(false);
  const [fuDate, setFuDate] = useState(() => ymd(today0()));
  const [fuNote, setFuNote] = useState('');

  // Sessions state
  const [sessDate, setSessDate] = useState(() => ymd(today0()));
  const [sessType, setSessType] = useState(SESSION_TYPES[0]);
  const [sessText, setSessText] = useState('');
  const [editingSessionId, setEditingSessionId] = useState(null);

  // Confirm delete states
  const [confirmDeleteMember, setConfirmDeleteMember] = useState(false);
  const [saving, setSaving] = useState(false);

  // Populate form on open or member change
  useEffect(() => {
    if (visible) {
      setActiveTab('details');
      setConfirmDeleteMember(false);
      setShowAddFu(false);
      setShowPhotoUrlPrompt(false);
      setEditingSessionId(null);

      if (member) {
        setName(member.name || '');
        setMobile(member.mobile || '');
        setEmail(member.email || '');
        setDob(member.dob || '');
        setLinkedin(member.linkedin || '');
        setPlan(member.plan || PLANS[0]);
        setLabel(member.label || '');
        setStart(member.start || '');
        setEnd(member.end || '');
        setComment(member.comment || '');
        setPhoto(member.photo || '');
      } else {
        setName('');
        setMobile('');
        setEmail('');
        setDob('');
        setLinkedin('');
        setPlan(initialPlan || PLANS[0]);
        setLabel('');
        setStart(ymd(today0()));
        setEnd('');
        setComment('');
        setPhoto('');
      }
    }
  }, [visible, member, initialPlan]);

  if (!visible) return null;

  // Photo selection from gallery
  const handlePickPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showToast('Media library permission is required to select photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
        base64: true
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.base64) {
          const dataUri = `data:image/jpeg;base64,${asset.base64}`;
          setPhoto(dataUri);
          showToast('Photo attached!');
        } else if (asset.uri) {
          setPhoto(asset.uri);
          showToast('Photo attached!');
        }
      }
    } catch (err) {
      showToast('Could not load photo from gallery.');
    }
  };

  const handleSavePhotoUrl = () => {
    const clean = photoUrlInput.trim();
    setPhoto(clean);
    setShowPhotoUrlPrompt(false);
    setPhotoUrlInput('');
    showToast(clean ? 'Photo URL set!' : 'Photo removed.');
  };

  // Quick End Date helper
  const handleSetEndDate = (monthsToAdd) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    const base = parseYMD(start) || today0();
    const target = addMonths(base, monthsToAdd);
    setEnd(ymd(target));
  };

  // Expiry calculation
  const tl = timeLeft(end);

  // Save Member
  const handleSaveMember = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      showToast('Please enter member name.');
      return;
    }

    setSaving(true);
    const memberData = {
      ...(member || {}),
      id: member?.id || uid(),
      name: cleanName,
      mobile: mobile.trim(),
      email: email.trim(),
      dob: dob.trim(),
      linkedin: normLinkedIn(linkedin),
      plan,
      label,
      start: start.trim(),
      end: end.trim(),
      comment: comment.trim(),
      photo: photo.trim()
    };

    const res = await saveCrmMember(memberData);
    setSaving(false);
    if (res) {
      onClose();
    }
  };

  // Delete Member
  const handleDeleteMember = async () => {
    if (!member?.id) return;
    setSaving(true);
    const success = await deleteCrmMember(member.id);
    setSaving(false);
    if (success) {
      onClose();
    }
  };

  // Follow-up actions
  const handleAddFollowUp = async () => {
    if (!member?.id) {
      showToast('Save member first to add follow-ups.');
      return;
    }
    if (!fuDate) {
      showToast('Please select a follow-up date.');
      return;
    }
    await saveCrmFollowUp(member.id, {
      date: fuDate,
      note: fuNote.trim()
    });
    setFuNote('');
    setShowAddFu(false);
    showToast('Follow-up scheduled!');
  };

  // Sessions actions
  const handleSaveSession = async () => {
    if (!member?.id) {
      showToast('Save member first to add session notes.');
      return;
    }
    const cleanText = sessText.trim();
    if (!cleanText) {
      showToast('Please enter session notes text.');
      return;
    }

    const sessData = {
      id: editingSessionId || undefined,
      date: sessDate,
      type: sessType,
      text: cleanText,
      by: session?._id || '',
      byName: session?.name || 'Coach'
    };

    await saveCrmSession(member.id, sessData);
    setSessText('');
    setEditingSessionId(null);
  };

  const sessionsList = Array.isArray(member?.sessions)
    ? [...member.sessions].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    : [];

  const followUpsList = Array.isArray(member?.followUps) ? member.followUps : [];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          { flex: 1 },
          Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
            paddingBottom: keyboardHeight,
          }
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.container, { backgroundColor: colors.bg }]}>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
            <View style={styles.headerLeft}>
              <Avatar
                photo={photo}
                name={name || 'New Member'}
                size={34}
                backgroundColor={colors.soft}
                textColor={colors.ink}
              />
              <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
                {isEdit ? name || 'Edit Member' : 'Add New Member'}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: colors.soft }]}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.ink} />
            </TouchableOpacity>
          </View>

          {/* Segmented Tabs Switcher */}
          <View style={[styles.tabsRow, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'details' && { backgroundColor: colors.soft, borderColor: colors.line }
              ]}
              onPress={() => setActiveTab('details')}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  { color: activeTab === 'details' ? colors.ink : colors.muted },
                  activeTab === 'details' && { fontWeight: '700' }
                ]}
              >
                Details
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'sessions' && { backgroundColor: colors.soft, borderColor: colors.line }
              ]}
              onPress={() => setActiveTab('sessions')}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  { color: activeTab === 'sessions' ? colors.ink : colors.muted },
                  activeTab === 'sessions' && { fontWeight: '700' }
                ]}
              >
                Session notes
              </Text>
              <View style={[styles.tabBadge, { backgroundColor: colors.accent }]}>
                <Text style={[styles.tabBadgeText, { color: colors.accentInk }]}>
                  {sessionsList.length}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Tab 1: Details */}
          {activeTab === 'details' && (
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Member Photo Row */}
              <View style={[styles.photoCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                <TouchableOpacity
                  style={styles.photoAvatarWrapper}
                  onPress={handlePickPhoto}
                  activeOpacity={0.8}
                >
                  <Avatar
                    photo={photo}
                    name={name || 'U'}
                    size={64}
                    backgroundColor={colors.soft}
                    textColor={colors.ink}
                  />
                  <View style={[styles.cameraBadge, { backgroundColor: colors.accent }]}>
                    <Camera size={14} color={colors.accentInk} />
                  </View>
                </TouchableOpacity>

                <View style={styles.photoActions}>
                  <Text style={[styles.photoCardLabel, { color: colors.muted }]}>MEMBER PHOTO</Text>
                  <View style={styles.photoButtonsRow}>
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.soft }]}
                      onPress={handlePickPhoto}
                    >
                      <Text style={[styles.smallBtnText, { color: colors.accent }]}>
                        {photo ? 'Change' : 'Add photo'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.soft }]}
                      onPress={() => setShowPhotoUrlPrompt(prev => !prev)}
                    >
                      <Text style={[styles.smallBtnText, { color: colors.ink }]}>URL</Text>
                    </TouchableOpacity>

                    {photo ? (
                      <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: colors.soft }]}
                        onPress={() => setPhoto('')}
                      >
                        <Text style={[styles.smallBtnText, { color: colors.danger }]}>Remove</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* URL Input Form (if prompt opened) */}
              {showPhotoUrlPrompt && (
                <View style={[styles.urlPromptCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                  <Text style={[styles.inputLabel, { color: colors.muted }]}>Paste Image URL:</Text>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
                    placeholder="https://example.com/avatar.jpg"
                    placeholderTextColor={colors.muted}
                    value={photoUrlInput}
                    onChangeText={setPhotoUrlInput}
                    autoCapitalize="none"
                  />
                  <View style={styles.urlPromptActions}>
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.soft }]}
                      onPress={() => setShowPhotoUrlPrompt(false)}
                    >
                      <Text style={{ color: colors.muted, fontSize: 13 }}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.accent }]}
                      onPress={handleSavePhotoUrl}
                    >
                      <Text style={{ color: colors.accentInk, fontWeight: '700', fontSize: 13 }}>Set Photo</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Member Name */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>MEMBER NAME *</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }]}
                  placeholder="e.g. Praleen Chopra"
                  placeholderTextColor={colors.muted}
                  value={name}
                  onChangeText={setName}
                />
              </View>

              {/* Mobile Number */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>MOBILE NUMBER</Text>
                <View style={styles.inputWithAction}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }]}
                    placeholder="e.g. 9810313007"
                    placeholderTextColor={colors.muted}
                    value={mobile}
                    onChangeText={setMobile}
                    keyboardType="phone-pad"
                  />
                  {mobile ? (
                    <TouchableOpacity
                      style={[styles.directActionBtn, { backgroundColor: '#25D366' }]}
                      onPress={() => {
                        const link = waLink(mobile);
                        if (link) Linking.openURL(link).catch(() => {});
                      }}
                    >
                      <MessageCircle size={16} color="#FFF" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              {/* Email & DOB Row */}
              <View style={styles.rowTwoCols}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.muted }]}>EMAIL ID</Text>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }]}
                    placeholder="name@company.com"
                    placeholderTextColor={colors.muted}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.muted }]}>DATE OF BIRTH (DOB)</Text>
                  <TouchableOpacity
                    style={[styles.datePickerBtn, { backgroundColor: colors.panel, borderColor: colors.line }]}
                    onPress={() => setDatePickerField('dob')}
                  >
                    <Text style={[styles.datePickerBtnText, { color: dob ? colors.ink : colors.muted }]}>
                      {dob ? fmtDate(dob) : 'mm/dd/yyyy'}
                    </Text>
                    <Calendar size={15} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* LinkedIn Profile */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>LINKEDIN PROFILE</Text>
                <View style={styles.inputWithAction}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }]}
                    placeholder="linkedin.com/in/member-name"
                    placeholderTextColor={colors.muted}
                    value={linkedin}
                    onChangeText={setLinkedin}
                    autoCapitalize="none"
                  />
                  {linkedin ? (
                    <TouchableOpacity
                      style={[styles.directActionBtn, { backgroundColor: '#0A66C2' }]}
                      onPress={() => {
                        const u = normLinkedIn(linkedin);
                        if (u) Linking.openURL(u).catch(() => {});
                      }}
                    >
                      <LinkedinIcon size={16} color="#FFF" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              {/* Plan Type Selector */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>PLAN TYPE *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsScroll}>
                  {PLANS.map(p => {
                    const isSelected = plan === p;
                    return (
                      <TouchableOpacity
                        key={p}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: isSelected ? colors.accent : colors.panel,
                            borderColor: isSelected ? colors.accent : colors.line
                          }
                        ]}
                        onPress={() => setPlan(p)}
                      >
                        <Text
                          style={[
                            styles.selectorPillText,
                            { color: isSelected ? colors.accentInk : colors.ink },
                            isSelected && { fontWeight: '700' }
                          ]}
                        >
                          {p}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Label (Archetype) Selector */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>LABEL (ARCHETYPE)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsScroll}>
                  <TouchableOpacity
                    style={[
                      styles.selectorPill,
                      {
                        backgroundColor: !label ? colors.soft : colors.panel,
                        borderColor: !label ? colors.ink : colors.line
                      }
                    ]}
                    onPress={() => setLabel('')}
                  >
                    <Text style={[styles.selectorPillText, { color: colors.ink }, !label && { fontWeight: '700' }]}>
                      No label
                    </Text>
                  </TouchableOpacity>

                  {Object.entries(LABELS).map(([k, meta]) => {
                    const isSelected = label === k;
                    return (
                      <TouchableOpacity
                        key={k}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: isSelected ? `${meta.color}25` : colors.panel,
                            borderColor: isSelected ? meta.color : colors.line
                          }
                        ]}
                        onPress={() => setLabel(k)}
                      >
                        <Text
                          style={[
                            styles.selectorPillText,
                            { color: isSelected ? meta.color : colors.ink },
                            isSelected && { fontWeight: '700' }
                          ]}
                        >
                          {meta.avatar} · {meta.stage}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Start & End Dates */}
              <View style={styles.rowTwoCols}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.muted }]}>START DATE</Text>
                  <TouchableOpacity
                    style={[styles.datePickerBtn, { backgroundColor: colors.panel, borderColor: colors.line }]}
                    onPress={() => setDatePickerField('start')}
                  >
                    <Text style={[styles.datePickerBtnText, { color: start ? colors.ink : colors.muted }]}>
                      {start ? fmtDate(start) : 'Pick date'}
                    </Text>
                    <Calendar size={15} color={colors.muted} />
                  </TouchableOpacity>
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.muted }]}>END DATE</Text>
                  <TouchableOpacity
                    style={[styles.datePickerBtn, { backgroundColor: colors.panel, borderColor: colors.line }]}
                    onPress={() => setDatePickerField('end')}
                  >
                    <Text style={[styles.datePickerBtnText, { color: end ? colors.ink : colors.muted }]}>
                      {end ? fmtDate(end) : 'Pick date'}
                    </Text>
                    <Calendar size={15} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Quick Set End Date Buttons */}
              <View style={styles.quickEndDateRow}>
                <Text style={[styles.quickEndDateTitle, { color: colors.muted }]}>Set end date:</Text>
                <TouchableOpacity
                  style={[styles.quickDateBtn, { backgroundColor: colors.soft }]}
                  onPress={() => handleSetEndDate(3)}
                >
                  <Text style={[styles.quickDateBtnText, { color: colors.ink }]}>+3 months</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.quickDateBtn, { backgroundColor: colors.soft }]}
                  onPress={() => handleSetEndDate(6)}
                >
                  <Text style={[styles.quickDateBtnText, { color: colors.ink }]}>+6 months</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.quickDateBtn, { backgroundColor: colors.soft }]}
                  onPress={() => handleSetEndDate(12)}
                >
                  <Text style={[styles.quickDateBtnText, { color: colors.ink }]}>+12 months</Text>
                </TouchableOpacity>
              </View>

              {/* Expiry Tag Display */}
              {tl && (
                <View style={styles.expiryTagWrap}>
                  <View
                    style={[
                      styles.expiryTagPill,
                      {
                        backgroundColor: tl.status === 'expired' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                        borderColor: tl.status === 'expired' ? '#EF4444' : '#10B981'
                      }
                    ]}
                  >
                    <Clock size={13} color={tl.status === 'expired' ? '#EF4444' : '#10B981'} />
                    <Text
                      style={[
                        styles.expiryTagText,
                        { color: tl.status === 'expired' ? '#EF4444' : '#10B981' }
                      ]}
                    >
                      {tl.label}
                    </Text>
                  </View>
                </View>
              )}

              {/* Comment / Context */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.muted }]}>COMMENT</Text>
                <TextInput
                  style={[
                    styles.textArea,
                    { backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }
                  ]}
                  placeholder="Context, goals, anything the team should know"
                  placeholderTextColor={colors.muted}
                  value={comment}
                  onChangeText={setComment}
                  multiline
                  numberOfLines={4}
                />
              </View>

              {/* Follow-ups Section */}
              {isEdit && (
                <View style={[styles.followUpsCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                  <View style={styles.fuHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                      FOLLOW-UPS ({followUpsList.length})
                    </Text>
                    <TouchableOpacity
                      style={[styles.addFuBtn, { backgroundColor: colors.soft }]}
                      onPress={() => setShowAddFu(prev => !prev)}
                    >
                      <Plus size={14} color={colors.accent} />
                      <Text style={[styles.addFuBtnText, { color: colors.accent }]}>
                        {showAddFu ? 'Cancel' : 'Add Follow-up'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Add Follow-up Form */}
                  {showAddFu && (
                    <View style={[styles.addFuForm, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                      <TouchableOpacity
                        style={[styles.datePickerBtn, { backgroundColor: colors.panel, borderColor: colors.line }]}
                        onPress={() => setDatePickerField('fuDate')}
                      >
                        <Text style={[styles.datePickerBtnText, { color: fuDate ? colors.ink : colors.muted }]}>
                          {fuDate ? fmtDate(fuDate) : 'Pick Date'}
                        </Text>
                        <Calendar size={15} color={colors.muted} />
                      </TouchableOpacity>

                      <TextInput
                        style={[styles.textInput, { backgroundColor: colors.panel, color: colors.ink, borderColor: colors.line }]}
                        placeholder="Follow-up note (e.g. Call regarding renewal)"
                        placeholderTextColor={colors.muted}
                        value={fuNote}
                        onChangeText={setFuNote}
                      />

                      <TouchableOpacity
                        style={[styles.saveFuBtn, { backgroundColor: colors.accent }]}
                        onPress={handleAddFollowUp}
                      >
                        <Text style={[styles.saveFuBtnText, { color: colors.accentInk }]}>Save Follow-up</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Follow-ups List */}
                  {followUpsList.length === 0 && !showAddFu ? (
                    <Text style={[styles.emptyFuText, { color: colors.muted }]}>No scheduled follow-ups.</Text>
                  ) : (
                    <View style={styles.fuItemsList}>
                      {followUpsList.map(f => (
                        <View key={f.id} style={[styles.fuItem, { borderBottomColor: colors.line }]}>
                          <TouchableOpacity
                            style={[
                              styles.fuCheckbox,
                              { borderColor: f.done ? colors.accent : colors.line },
                              f.done && { backgroundColor: colors.accent }
                            ]}
                            onPress={() => toggleCrmFollowUp(member.id, f.id)}
                          >
                            {f.done && <Check size={12} color={colors.accentInk} />}
                          </TouchableOpacity>

                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text
                                style={[
                                  styles.fuDateTag,
                                  { color: colors.accent },
                                  f.done && { textDecorationLine: 'line-through', opacity: 0.5 }
                                ]}
                              >
                                {fmtDate(f.date)}
                              </Text>
                              {f.byName ? (
                                <Text style={[styles.fuAuthor, { color: colors.muted }]}>
                                  · by {f.byName}
                                </Text>
                              ) : null}
                            </View>
                            {f.note ? (
                              <Text
                                style={[
                                  styles.fuNoteText,
                                  { color: colors.ink },
                                  f.done && { textDecorationLine: 'line-through', opacity: 0.5 }
                                ]}
                              >
                                {f.note}
                              </Text>
                            ) : null}
                          </View>

                          <TouchableOpacity
                            onPress={() => deleteCrmFollowUp(member.id, f.id)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Trash2 size={15} color={colors.danger} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          )}

          {/* Tab 2: Session Notes */}
          {activeTab === 'sessions' && (
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Add / Edit Session Form */}
              <View style={[styles.sessionFormCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                <View style={styles.sessFormHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                    {editingSessionId ? 'EDIT SESSION NOTE' : 'NEW SESSION NOTE'}
                  </Text>
                  {editingSessionId && (
                    <TouchableOpacity
                      onPress={() => {
                        setEditingSessionId(null);
                        setSessText('');
                      }}
                    >
                      <Text style={{ color: colors.danger, fontSize: 13 }}>Cancel Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Session Date & Type Selector */}
                <View style={styles.sessControlsRow}>
                  <TouchableOpacity
                    style={[styles.datePickerBtn, { backgroundColor: colors.soft, borderColor: colors.line, flex: 1 }]}
                    onPress={() => setDatePickerField('sessDate')}
                  >
                    <Text style={[styles.datePickerBtnText, { color: colors.ink }]}>
                      {fmtDate(sessDate)}
                    </Text>
                    <Calendar size={15} color={colors.muted} />
                  </TouchableOpacity>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {SESSION_TYPES.map(t => {
                      const isSel = sessType === t;
                      return (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.sessTypePill,
                            {
                              backgroundColor: isSel ? colors.accent : colors.soft,
                              borderColor: isSel ? colors.accent : colors.line
                            }
                          ]}
                          onPress={() => setSessType(t)}
                        >
                          <Text
                            style={[
                              styles.sessTypePillText,
                              { color: isSel ? colors.accentInk : colors.ink },
                              isSel && { fontWeight: '700' }
                            ]}
                          >
                            {t}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Session Text Input */}
                <TextInput
                  style={[
                    styles.sessionTextInput,
                    { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }
                  ]}
                  placeholder="Key takeaways, decisions, action items from this session…"
                  placeholderTextColor={colors.muted}
                  value={sessText}
                  onChangeText={setSessText}
                  multiline
                  numberOfLines={4}
                />

                <TouchableOpacity
                  style={[styles.saveSessionBtn, { backgroundColor: colors.accent }]}
                  onPress={handleSaveSession}
                >
                  <Text style={[styles.saveSessionBtnText, { color: colors.accentInk }]}>
                    {editingSessionId ? 'Update Session Note' : 'Save Session Note'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Past Sessions List */}
              <View style={styles.sessionsListWrap}>
                <Text style={[styles.sectionTitle, { color: colors.muted, marginBottom: 10 }]}>
                  PAST SESSIONS ({sessionsList.length})
                </Text>

                {sessionsList.length === 0 ? (
                  <View style={[styles.emptySessionsCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                    <FileText size={32} color={colors.muted} />
                    <Text style={[styles.emptyTitle, { color: colors.ink, marginTop: 8 }]}>No session notes yet</Text>
                    <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
                      Record coaching calls, MoM, reviews, and client milestones here.
                    </Text>
                  </View>
                ) : (
                  sessionsList.map(s => (
                    <View
                      key={s.id}
                      style={[styles.sessionCard, { backgroundColor: colors.panel, borderColor: colors.line }]}
                    >
                      <View style={styles.sessionCardHeader}>
                        <View style={styles.sessionCardBadges}>
                          <View style={[styles.sessBadge, { backgroundColor: `${colors.accent}20` }]}>
                            <Text style={[styles.sessBadgeText, { color: colors.accent }]}>{s.type || 'Session'}</Text>
                          </View>
                          <Text style={[styles.sessDateText, { color: colors.ink }]}>{fmtDate(s.date)}</Text>
                          {s.byName ? (
                            <Text style={[styles.sessAuthorText, { color: colors.muted }]}>· by {s.byName}</Text>
                          ) : null}
                        </View>

                        <View style={styles.sessionCardActions}>
                          <TouchableOpacity
                            style={[styles.sessActionIcon, { backgroundColor: colors.soft }]}
                            onPress={() => {
                              setEditingSessionId(s.id);
                              setSessDate(s.date || ymd(today0()));
                              setSessType(s.type || 'Session');
                              setSessText(s.text || '');
                            }}
                          >
                            <Edit2 size={13} color={colors.ink} />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.sessActionIcon, { backgroundColor: colors.soft }]}
                            onPress={() => {
                              Alert.alert('Delete Session', 'Are you sure you want to delete this session note?', [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () => deleteCrmSession(member.id, s.id)
                                }
                              ]);
                            }}
                          >
                            <Trash2 size={13} color={colors.danger} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      <Text style={[styles.sessionBodyText, { color: colors.ink }]}>{s.text}</Text>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          )}

          {/* Footer Actions (Only in Details Tab) */}
          {activeTab === 'details' && (
            <View style={[styles.footer, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
              {isEdit ? (
                confirmDeleteMember ? (
                  <View style={styles.deleteConfirmRow}>
                    <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>Confirm?</Text>
                    <TouchableOpacity
                      style={[styles.confirmDeleteBtn, { backgroundColor: colors.danger }]}
                      onPress={handleDeleteMember}
                    >
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Yes, Delete</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.soft }]}
                      onPress={() => setConfirmDeleteMember(false)}
                    >
                      <Text style={{ color: colors.ink, fontSize: 12 }}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => setConfirmDeleteMember(true)}
                  >
                    <Text style={[styles.deleteBtnText, { color: colors.danger }]}>Delete</Text>
                  </TouchableOpacity>
                )
              ) : <View />}

              <View style={styles.footerRight}>
                <TouchableOpacity
                  style={[styles.cancelBtn, { backgroundColor: colors.soft }]}
                  onPress={onClose}
                >
                  <Text style={[styles.cancelBtnText, { color: colors.ink }]}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: colors.accent }]}
                  onPress={handleSaveMember}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={colors.accentInk} />
                  ) : (
                    <Text style={[styles.saveBtnText, { color: colors.accentInk }]}>
                      {isEdit ? 'Save changes' : 'Create member'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Reusable Date Picker Modal */}
          <DatePickerModal
            visible={!!datePickerField}
            title={
              datePickerField === 'dob' ? 'Date of Birth' :
              datePickerField === 'start' ? 'Start Date' :
              datePickerField === 'end' ? 'End Date' :
              datePickerField === 'fuDate' ? 'Follow-up Date' : 'Session Date'
            }
            initialDate={
              datePickerField === 'dob' ? dob :
              datePickerField === 'start' ? start :
              datePickerField === 'end' ? end :
              datePickerField === 'fuDate' ? fuDate : sessDate
            }
            onSelect={(selectedYmd) => {
              if (datePickerField === 'dob') setDob(selectedYmd);
              else if (datePickerField === 'start') setStart(selectedYmd);
              else if (datePickerField === 'end') setEnd(selectedYmd);
              else if (datePickerField === 'fuDate') setFuDate(selectedYmd);
              else if (datePickerField === 'sessDate') setSessDate(selectedYmd);
            }}
            onClose={() => setDatePickerField(null)}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    flex: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
  tabBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 14,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 16,
  },
  photoAvatarWrapper: {
    position: 'relative',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: {
    flex: 1,
    gap: 6,
  },
  photoCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  photoButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  urlPromptCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  urlPromptActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  fieldGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  textInput: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  inputWithAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  directActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  datePickerBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePickerBtnText: {
    fontSize: 13,
  },
  pillsScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  selectorPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  selectorPillText: {
    fontSize: 13,
  },
  quickEndDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: -4,
  },
  quickEndDateTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  quickDateBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  quickDateBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  expiryTagWrap: {
    flexDirection: 'row',
    marginTop: -2,
  },
  expiryTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  expiryTagText: {
    fontSize: 12,
    fontWeight: '700',
  },
  textArea: {
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  followUpsCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  fuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  addFuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  addFuBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  addFuForm: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  saveFuBtn: {
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveFuBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyFuText: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  fuItemsList: {
    gap: 8,
  },
  fuItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  fuCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  fuDateTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  fuAuthor: {
    fontSize: 11,
  },
  fuNoteText: {
    fontSize: 13,
    marginTop: 2,
  },
  sessionFormCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  sessFormHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sessTypePill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  sessTypePillText: {
    fontSize: 12,
  },
  sessionTextInput: {
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  saveSessionBtn: {
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSessionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  sessionsListWrap: {
    gap: 10,
  },
  emptySessionsCard: {
    padding: 30,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 240,
    marginTop: 4,
  },
  sessionCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  sessionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionCardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  sessBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sessBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sessDateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sessAuthorText: {
    fontSize: 11,
  },
  sessionCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sessActionIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionBodyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  deleteBtn: {
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  deleteConfirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmDeleteBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
