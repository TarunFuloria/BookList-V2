import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView
} from 'react-native';
import { X, ShieldCheck, Lock, Eye, Database, Check } from 'lucide-react-native';
import { useApp } from '../context/AppContext';

export const PrivacyPolicyModal = ({ visible, onClose }) => {
  const { colors } = useApp();

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <ShieldCheck size={20} color="#10B981" />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.ink }]}>Privacy Policy & Data Rights</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  Compliant with Digital Personal Data Protection (DPDP) Act
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView contentContainerStyle={styles.scrollBody}>
            <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
              <View style={styles.cardHeader}>
                <Lock size={16} color={colors.accent} />
                <Text style={[styles.cardTitle, { color: colors.ink }]}>Data Protection & Storage</Text>
              </View>
              <Text style={[styles.cardText, { color: colors.muted }]}>
                Your notes, lists, journals, and CRM interactions are encrypted at rest and in transit via TLS. Passwords and PINs are cryptographically hashed using industry-standard salted hashing algorithms.
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
              <View style={styles.cardHeader}>
                <Eye size={16} color={colors.accent} />
                <Text style={[styles.cardTitle, { color: colors.ink }]}>Purpose & Use of Information</Text>
              </View>
              <Text style={[styles.cardText, { color: colors.muted }]}>
                We only collect data strictly necessary to provide MyDeepwork synchronization, collaboration, session notes, and audit logging. We do not sell or monetize personal data to third parties.
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
              <View style={styles.cardHeader}>
                <Database size={16} color={colors.accent} />
                <Text style={[styles.cardTitle, { color: colors.ink }]}>Your Rights under DPDP Act</Text>
              </View>
              <Text style={[styles.cardText, { color: colors.muted }]}>
                As a data principal, you have the right to access, correct, complete, or request erasure of your personal data at any time. You can also view and terminate active device sessions in real-time.
              </Text>
            </View>

            <View style={styles.contactBox}>
              <Text style={[styles.contactLabel, { color: colors.muted }]}>
                Data Protection & Grievance Contact:
              </Text>
              <Text style={[styles.contactEmail, { color: colors.accent }]}>
                hello@wowos.in
              </Text>
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer, { borderTopColor: colors.line }]}>
            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: colors.accent }]}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Check size={16} color={colors.accentInk} />
              <Text style={[styles.confirmText, { color: colors.accentInk }]}>
                Understood & Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end'
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 16,
    fontWeight: '700'
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 2
  },
  closeBtn: {
    padding: 6
  },
  scrollBody: {
    padding: 20,
    gap: 14
  },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700'
  },
  cardText: {
    fontSize: 12.5,
    lineHeight: 19
  },
  contactBox: {
    padding: 12,
    alignItems: 'center',
    gap: 4
  },
  contactLabel: {
    fontSize: 12
  },
  contactEmail: {
    fontSize: 13,
    fontWeight: '700'
  },
  footer: {
    padding: 16,
    borderTopWidth: 1
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700'
  }
});
