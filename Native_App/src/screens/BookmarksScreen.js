import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Linking,
  Platform,
  RefreshControl,
  Alert
} from 'react-native';
import { Haptics } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import {
  Search,
  Plus,
  Bookmark,
  MoreVertical,
  Trash2,
  Edit2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  X,
  Globe,
  Share2,
  MoveRight,
  RefreshCw,
  FolderPlus,
  Palette
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { useKeyboard } from '../hooks/useKeyboard';
import { BM_COLORS, FAV_TINTS, linkKind, hostOf, normUrl, parseLinks } from '../utils/bookmarks';

export const BookmarksScreen = () => {
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const {
    colors,
    bookmarks,
    bookmarksLoading,
    bookmarksStatus,
    fetchBookmarks,
    saveBookmarks,
    createBookmarkPage,
    updateBookmarkPage,
    deleteBookmarkPage,
    createBookmarkWidget,
    updateBookmarkWidget,
    deleteBookmarkWidget,
    addBookmarkLinks,
    deleteBookmarkLink,
    updateBookmarkLink,
    moveBookmarkWidget,
    showToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [inlineAddingWidgetId, setInlineAddingWidgetId] = useState(null);
  const [inlineLinkInput, setInlineLinkInput] = useState('');

  // Modals state
  const [pageModalVisible, setPageModalVisible] = useState(false);
  const [editingPage, setEditingPage] = useState(null); // null for new, or page object
  const [pageNameInput, setPageNameInput] = useState('');

  const [widgetModalVisible, setWidgetModalVisible] = useState(false);
  const [editingWidget, setEditingWidget] = useState(null); // null for new, or widget object
  const [widgetTitleInput, setWidgetTitleInput] = useState('');
  const [widgetColorInput, setWidgetColorInput] = useState('');

  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [activeWidgetForLinks, setActiveWidgetForLinks] = useState(null);
  const [bulkLinksText, setBulkLinksText] = useState('');

  const [editLinkModalVisible, setEditLinkModalVisible] = useState(false);
  const [targetWidgetId, setTargetWidgetId] = useState(null);
  const [editingLink, setEditingLink] = useState(null);
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [linkUrlInput, setLinkUrlInput] = useState('');

  const [pageOptionsVisible, setPageOptionsVisible] = useState(false);
  const [widgetOptionsModal, setWidgetOptionsModal] = useState({ visible: false, widget: null });
  const [moveModalVisible, setMoveModalVisible] = useState(false);

  const pages = bookmarks?.pages || [];
  const activePageId = bookmarks?.active || pages[0]?.id;

  const activePage = useMemo(() => {
    let p = pages.find(x => x.id === activePageId);
    if (!p && pages.length > 0) p = pages[0];
    return p || { id: 'default', name: 'Start page', widgets: [] };
  }, [pages, activePageId]);

  const widgets = activePage?.widgets || [];

  const totalLinks = useMemo(() => {
    return widgets.reduce((acc, w) => acc + (w.links?.length || 0), 0);
  }, [widgets]);

  const selectPage = (pageId) => {
    try { Haptics.selectionAsync(); } catch {}
    saveBookmarks(prev => ({
      ...prev,
      active: pageId
    }));
  };

  const handleOpenUrl = async (url) => {
    const validUrl = normUrl(url);
    if (!validUrl) {
      showToast('Invalid URL');
      return;
    }
    try {
      try { Haptics.selectionAsync(); } catch {}
      const supported = await Linking.canOpenURL(validUrl);
      if (supported) {
        await Linking.openURL(validUrl);
      } else {
        await Linking.openURL(validUrl);
      }
    } catch (err) {
      showToast('Could not open link in browser');
    }
  };

  const handleCopyUrl = async (url) => {
    try {
      await Clipboard.setStringAsync(url);
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      showToast('Copied to clipboard');
    } catch {
      showToast('Failed to copy');
    }
  };

  const handleToggleWidget = (widgetId, currentCollapsed) => {
    try { Haptics.selectionAsync(); } catch {}
    updateBookmarkWidget(activePage.id, widgetId, { collapsed: !currentCollapsed });
  };

  // Inline link addition
  const handleInlineAdd = (widgetId) => {
    const text = inlineLinkInput.trim();
    if (!text) return;
    const addedCount = addBookmarkLinks(activePage.id, widgetId, text);
    if (addedCount > 0) {
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      showToast(`Added ${addedCount} link${addedCount > 1 ? 's' : ''}`);
      setInlineLinkInput('');
      setInlineAddingWidgetId(null);
    } else {
      showToast('Please enter a valid URL');
    }
  };

  // Bulk links submission
  const handleBulkAddSubmit = () => {
    if (!activeWidgetForLinks || !bulkLinksText.trim()) return;
    const count = addBookmarkLinks(activePage.id, activeWidgetForLinks.id, bulkLinksText.trim());
    if (count > 0) {
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      showToast(`Added ${count} link${count > 1 ? 's' : ''}`);
      setBulkLinksText('');
      setLinkModalVisible(false);
      setActiveWidgetForLinks(null);
    } else {
      showToast('No valid links found. Paste URLs or markdown links.');
    }
  };

  // Save Page modal (Create or Rename)
  const handleSavePage = () => {
    const name = pageNameInput.trim();
    if (!name) return;
    if (editingPage) {
      updateBookmarkPage(editingPage.id, { name });
      showToast('Page renamed');
    } else {
      createBookmarkPage(name);
      showToast('Page created');
    }
    setPageModalVisible(false);
    setEditingPage(null);
    setPageNameInput('');
  };

  // Confirm delete page
  const handleDeletePage = () => {
    if (pages.length <= 1) {
      showToast('Cannot delete the last page');
      return;
    }
    Alert.alert(
      'Delete Page',
      `Are you sure you want to delete "${activePage.name}" and all its widgets?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteBookmarkPage(activePage.id);
            setPageOptionsVisible(false);
            showToast('Page deleted');
          }
        }
      ]
    );
  };

  // Save Widget modal (Create or Update)
  const handleSaveWidget = () => {
    const title = widgetTitleInput.trim() || 'Untitled Widget';
    if (editingWidget) {
      updateBookmarkWidget(activePage.id, editingWidget.id, {
        title,
        color: widgetColorInput
      });
      showToast('Widget updated');
    } else {
      createBookmarkWidget(activePage.id, title, widgetColorInput);
      showToast('Widget created');
    }
    setWidgetModalVisible(false);
    setEditingWidget(null);
    setWidgetTitleInput('');
    setWidgetColorInput('');
  };

  // Confirm delete widget
  const handleDeleteWidget = (widget) => {
    Alert.alert(
      'Delete Widget',
      `Delete widget "${widget.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteBookmarkWidget(activePage.id, widget.id);
            setWidgetOptionsModal({ visible: false, widget: null });
            showToast('Widget deleted');
          }
        }
      ]
    );
  };

  // Save Edit Link
  const handleSaveEditLink = () => {
    if (!targetWidgetId || !editingLink) return;
    const url = normUrl(linkUrlInput);
    if (!url) {
      showToast('Please enter a valid URL');
      return;
    }
    updateBookmarkLink(activePage.id, targetWidgetId, editingLink.id, {
      title: linkTitleInput.trim() || autoTitle(url),
      url
    });
    setEditLinkModalVisible(false);
    setEditingLink(null);
    setTargetWidgetId(null);
    showToast('Link updated');
  };

  // Filter links for search
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results = [];
    pages.forEach(p => {
      (p.widgets || []).forEach(w => {
        (w.links || []).forEach(l => {
          const matchTitle = (l.title || '').toLowerCase().includes(q);
          const matchUrl = (l.url || '').toLowerCase().includes(q);
          const matchWidget = (w.title || '').toLowerCase().includes(q);
          const matchPage = (p.name || '').toLowerCase().includes(q);
          if (matchTitle || matchUrl || matchWidget || matchPage) {
            results.push({
              link: l,
              widget: w,
              page: p
            });
          }
        });
      });
    });
    return results;
  }, [searchQuery, pages]);

  const renderFaviconBadge = (url) => {
    const kind = linkKind(url);
    if (kind) {
      return (
        <View style={[styles.kindBadge, { backgroundColor: kind.c }]}>
          <Text style={styles.kindBadgeText}>{kind.l}</Text>
        </View>
      );
    }
    const host = hostOf(url);
    const letter = (host[0] || 'W').toUpperCase();
    return (
      <View style={[styles.kindBadge, { backgroundColor: colors.soft }]}>
        <Text style={[styles.kindBadgeText, { color: colors.ink }]}>{letter}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <AppHeader
        title={activePage?.name || 'Bookmarks'}
        subtitle={`${widgets.length} widget${widgets.length === 1 ? '' : 's'} · ${totalLinks} link${totalLinks === 1 ? '' : 's'} · ${bookmarksStatus}`}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.addWidgetPill, { backgroundColor: colors.accent }]}
              onPress={() => {
                try { Haptics.selectionAsync(); } catch {}
                setEditingWidget(null);
                setWidgetTitleInput('');
                setWidgetColorInput('');
                setWidgetModalVisible(true);
              }}
              activeOpacity={0.8}
            >
              <Plus size={16} color={colors.accentInk} style={{ marginRight: 4 }} />
              <Text style={[styles.addWidgetText, { color: colors.accentInk }]}>Widget</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerIconBtn, { backgroundColor: colors.soft }]}
              onPress={() => {
                try { Haptics.selectionAsync(); } catch {}
                fetchBookmarks();
              }}
              activeOpacity={0.7}
            >
              <RefreshCw size={17} color={colors.muted} />
            </TouchableOpacity>
          </View>
        }
      />

      {/* Search Bar */}
      <View style={[styles.searchWrap, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <View style={[styles.searchInputRow, { backgroundColor: colors.soft }]}>
          <Search size={18} color={colors.muted} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, { color: colors.ink }]}
            placeholder="Search bookmarks or the web..."
            placeholderTextColor={colors.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Pages Horizontal Tab Scroll */}
      <View style={[styles.pagesBar, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pagesScrollContent}
        >
          {pages.map((p) => {
            const isActive = p.id === activePage.id;
            return (
              <TouchableOpacity
                key={p.id}
                style={[
                  styles.pageTab,
                  {
                    backgroundColor: isActive ? colors.accent : colors.soft,
                    borderColor: isActive ? colors.accent : colors.line
                  }
                ]}
                onPress={() => selectPage(p.id)}
                onLongPress={() => {
                  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}
                  setPageOptionsVisible(true);
                }}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.pageTabText,
                    {
                      color: isActive ? colors.accentInk : colors.ink,
                      fontWeight: isActive ? '700' : '500'
                    }
                  ]}
                  numberOfLines={1}
                >
                  {p.name || 'Untitled'}
                </Text>
                {isActive && (
                  <TouchableOpacity
                    onPress={() => setPageOptionsVisible(true)}
                    style={styles.pageOptionsDot}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <MoreVertical size={13} color={colors.accentInk} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={[styles.newPageBtn, { backgroundColor: colors.soft, borderColor: colors.line }]}
            onPress={() => {
              try { Haptics.selectionAsync(); } catch {}
              setEditingPage(null);
              setPageNameInput('');
              setPageModalVisible(true);
            }}
            activeOpacity={0.7}
          >
            <Plus size={16} color={colors.ink} />
            <Text style={[styles.newPageBtnText, { color: colors.ink }]}>Page</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Main Content Area */}
      {searchQuery.trim().length > 0 ? (
        // Search Results List
        <ScrollView style={styles.contentScroll} contentContainerStyle={styles.searchScrollContent}>
          <Text style={[styles.searchResultHeader, { color: colors.muted }]}>
            {searchResults.length} bookmark{searchResults.length === 1 ? '' : 's'} found
          </Text>

          {searchResults.map(({ link, widget, page }) => (
            <TouchableOpacity
              key={link.id}
              style={[styles.searchResultItem, { backgroundColor: colors.panel, borderColor: colors.line }]}
              onPress={() => handleOpenUrl(link.url)}
              activeOpacity={0.7}
            >
              {renderFaviconBadge(link.url)}
              <View style={styles.searchResultTextWrap}>
                <Text style={[styles.searchResultTitle, { color: colors.ink }]} numberOfLines={1}>
                  {link.title || autoTitle(link.url)}
                </Text>
                <Text style={[styles.searchResultHost, { color: colors.muted }]} numberOfLines={1}>
                  {hostOf(link.url)} · <Text style={{ color: colors.accent }}>{page.name} › {widget.title}</Text>
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => handleCopyUrl(link.url)}
                style={styles.searchActionBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Copy size={16} color={colors.muted} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}

          {/* Web Google Search Action */}
          <TouchableOpacity
            style={[styles.webSearchBanner, { backgroundColor: colors.soft, borderColor: colors.line }]}
            onPress={() => handleOpenUrl(`https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`)}
            activeOpacity={0.75}
          >
            <Globe size={18} color={colors.accent} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.webSearchTitle, { color: colors.ink }]}>
                Search Google for "{searchQuery}"
              </Text>
              <Text style={[styles.webSearchSub, { color: colors.muted }]}>
                Open web search in your browser
              </Text>
            </View>
            <ExternalLink size={16} color={colors.muted} />
          </TouchableOpacity>
        </ScrollView>
      ) : (
        // Widgets Grid / List
        <ScrollView
          style={styles.contentScroll}
          contentContainerStyle={styles.widgetsScrollContent}
          refreshControl={
            <RefreshControl
              refreshing={bookmarksLoading}
              onRefresh={fetchBookmarks}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        >
          {widgets.length === 0 ? (
            <View style={[styles.emptyContainer, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.soft }]}>
                <Bookmark size={36} color={colors.accent} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>No widgets yet</Text>
              <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
                Create widget cards to organize your favorite bookmarks, tools, docs, and links.
              </Text>
              <TouchableOpacity
                style={[styles.emptyActionBtn, { backgroundColor: colors.accent }]}
                onPress={() => {
                  try { Haptics.selectionAsync(); } catch {}
                  setEditingWidget(null);
                  setWidgetTitleInput('');
                  setWidgetColorInput('');
                  setWidgetModalVisible(true);
                }}
              >
                <Plus size={18} color={colors.accentInk} style={{ marginRight: 6 }} />
                <Text style={[styles.emptyActionText, { color: colors.accentInk }]}>Add First Widget</Text>
              </TouchableOpacity>
            </View>
          ) : (
            widgets.map((widget) => {
              const widgetColor = BM_COLORS[widget.color] || colors.accent;
              const isCollapsed = !!widget.collapsed;
              const links = widget.links || [];
              const isAddingInline = inlineAddingWidgetId === widget.id;

              return (
                <View
                  key={widget.id}
                  style={[
                    styles.widgetCard,
                    {
                      backgroundColor: colors.panel,
                      borderColor: colors.line
                    }
                  ]}
                >
                  {/* Widget Card Header */}
                  <View style={[styles.widgetHeader, { borderBottomColor: isCollapsed ? 'transparent' : colors.line }]}>
                    <TouchableOpacity
                      style={styles.widgetHeaderLeft}
                      onPress={() => handleToggleWidget(widget.id, isCollapsed)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.widgetColorDot, { backgroundColor: widgetColor }]} />
                      <Text style={[styles.widgetTitle, { color: colors.ink }]} numberOfLines={1}>
                        {widget.title}
                      </Text>
                      <View style={[styles.widgetBadge, { backgroundColor: colors.soft }]}>
                        <Text style={[styles.widgetBadgeText, { color: colors.muted }]}>{links.length}</Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.widgetHeaderRight}>
                      <TouchableOpacity
                        onPress={() => handleToggleWidget(widget.id, isCollapsed)}
                        style={styles.widgetIconBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        {isCollapsed ? (
                          <ChevronDown size={18} color={colors.muted} />
                        ) : (
                          <ChevronUp size={18} color={colors.muted} />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          try { Haptics.selectionAsync(); } catch {}
                          setWidgetOptionsModal({ visible: true, widget });
                        }}
                        style={styles.widgetIconBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <MoreVertical size={18} color={colors.muted} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Widget Links List */}
                  {!isCollapsed && (
                    <View style={styles.widgetBody}>
                      {links.length === 0 ? (
                        <View style={styles.widgetEmptyLinks}>
                          <Text style={[styles.widgetEmptyLinksText, { color: colors.muted }]}>
                            No links in this widget
                          </Text>
                        </View>
                      ) : (
                        links.map((link) => (
                          <TouchableOpacity
                            key={link.id}
                            style={[styles.linkRow, { borderBottomColor: colors.line }]}
                            onPress={() => handleOpenUrl(link.url)}
                            activeOpacity={0.65}
                          >
                            {renderFaviconBadge(link.url)}

                            <View style={styles.linkInfoWrap}>
                              <Text style={[styles.linkTitleText, { color: colors.ink }]} numberOfLines={1}>
                                {link.title || autoTitle(link.url)}
                              </Text>
                              <Text style={[styles.linkHostText, { color: colors.muted }]} numberOfLines={1}>
                                {hostOf(link.url)}
                              </Text>
                            </View>

                            <View style={styles.linkRowActions}>
                              <TouchableOpacity
                                onPress={() => handleCopyUrl(link.url)}
                                style={styles.linkActionBtn}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              >
                                <Copy size={15} color={colors.muted} />
                              </TouchableOpacity>

                              <TouchableOpacity
                                onPress={() => {
                                  try { Haptics.selectionAsync(); } catch {}
                                  setTargetWidgetId(widget.id);
                                  setEditingLink(link);
                                  setLinkTitleInput(link.title || '');
                                  setLinkUrlInput(link.url || '');
                                  setEditLinkModalVisible(true);
                                }}
                                style={styles.linkActionBtn}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              >
                                <Edit2 size={15} color={colors.muted} />
                              </TouchableOpacity>

                              <TouchableOpacity
                                onPress={() => {
                                  try { Haptics.selectionAsync(); } catch {}
                                  deleteBookmarkLink(activePage.id, widget.id, link.id);
                                  showToast('Link removed');
                                }}
                                style={styles.linkActionBtn}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              >
                                <Trash2 size={15} color={colors.danger} />
                              </TouchableOpacity>
                            </View>
                          </TouchableOpacity>
                        ))
                      )}

                      {/* Widget Footer / Add Link */}
                      {isAddingInline ? (
                        <View style={[styles.inlineAddRow, { backgroundColor: colors.soft }]}>
                          <TextInput
                            style={[styles.inlineAddInput, { color: colors.ink }]}
                            placeholder="Paste URL or [title](url)..."
                            placeholderTextColor={colors.muted}
                            value={inlineLinkInput}
                            onChangeText={setInlineLinkInput}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoFocus
                            onSubmitEditing={() => handleInlineAdd(widget.id)}
                          />
                          <TouchableOpacity
                            style={[styles.inlineAddBtn, { backgroundColor: colors.accent }]}
                            onPress={() => handleInlineAdd(widget.id)}
                          >
                            <Plus size={16} color={colors.accentInk} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.inlineCancelBtn}
                            onPress={() => {
                              setInlineAddingWidgetId(null);
                              setInlineLinkInput('');
                            }}
                          >
                            <X size={16} color={colors.muted} />
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={styles.widgetFooterBar}>
                          <TouchableOpacity
                            style={styles.widgetAddLinkBtn}
                            onPress={() => {
                              try { Haptics.selectionAsync(); } catch {}
                              setInlineAddingWidgetId(widget.id);
                            }}
                            activeOpacity={0.7}
                          >
                            <Plus size={15} color={colors.accent} style={{ marginRight: 5 }} />
                            <Text style={[styles.widgetAddLinkText, { color: colors.accent }]}>Quick Add</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.widgetBulkAddBtn}
                            onPress={() => {
                              try { Haptics.selectionAsync(); } catch {}
                              setActiveWidgetForLinks(widget);
                              setBulkLinksText('');
                              setLinkModalVisible(true);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.widgetBulkAddText, { color: colors.muted }]}>+ Bulk Add</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* MODAL 1: Create or Rename Page */}
      <Modal visible={pageModalVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.modalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>
              {editingPage ? 'Rename Page' : 'New Bookmarks Page'}
            </Text>
            <Text style={[styles.modalSub, { color: colors.muted }]}>
              Organize your links by topic or project.
            </Text>

            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="e.g. Work, Research, Personal..."
              placeholderTextColor={colors.muted}
              value={pageNameInput}
              onChangeText={setPageNameInput}
              autoFocus
            />

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => setPageModalVisible(false)}
              >
                <Text style={[styles.modalBtnCancelText, { color: colors.ink }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleSavePage}
              >
                <Text style={[styles.modalBtnConfirmText, { color: colors.accentInk }]}>
                  {editingPage ? 'Save' : 'Create'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: Page Options Menu */}
      <Modal visible={pageOptionsVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.menuModalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.menuHeader}>
              <Text style={[styles.menuTitle, { color: colors.ink }]}>{activePage?.name}</Text>
              <TouchableOpacity onPress={() => setPageOptionsVisible(false)}>
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.menuItem, { borderBottomColor: colors.line }]}
              onPress={() => {
                setPageOptionsVisible(false);
                setEditingPage(activePage);
                setPageNameInput(activePage.name);
                setPageModalVisible(true);
              }}
            >
              <Edit2 size={18} color={colors.ink} style={{ marginRight: 12 }} />
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Rename Page</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuItem, { borderBottomColor: colors.line }]}
              onPress={() => {
                setPageOptionsVisible(false);
                setEditingWidget(null);
                setWidgetTitleInput('');
                setWidgetColorInput('');
                setWidgetModalVisible(true);
              }}
            >
              <Plus size={18} color={colors.accent} style={{ marginRight: 12 }} />
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Add Widget to this Page</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleDeletePage}
            >
              <Trash2 size={18} color={colors.danger} style={{ marginRight: 12 }} />
              <Text style={[styles.menuItemText, { color: colors.danger }]}>Delete Page</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: Create or Edit Widget */}
      <Modal visible={widgetModalVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.modalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>
              {editingWidget ? 'Edit Widget' : 'New Widget'}
            </Text>

            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="Widget title (e.g. Daily Tools)"
              placeholderTextColor={colors.muted}
              value={widgetTitleInput}
              onChangeText={setWidgetTitleInput}
              autoFocus
            />

            <Text style={[styles.colorPickerLabel, { color: colors.muted }]}>Card Accent Color</Text>
            <View style={styles.colorSwatchesRow}>
              {Object.keys(BM_COLORS).map((colorKey) => {
                const hex = BM_COLORS[colorKey] || colors.accent;
                const isSelected = widgetColorInput === colorKey;
                return (
                  <TouchableOpacity
                    key={colorKey}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: hex },
                      isSelected && styles.colorSwatchSelected
                    ]}
                    onPress={() => setWidgetColorInput(colorKey)}
                  >
                    {isSelected && <Check size={14} color="#FFF" />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => setWidgetModalVisible(false)}
              >
                <Text style={[styles.modalBtnCancelText, { color: colors.ink }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleSaveWidget}
              >
                <Text style={[styles.modalBtnConfirmText, { color: colors.accentInk }]}>
                  {editingWidget ? 'Save' : 'Add Widget'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 4: Widget Options Menu */}
      <Modal visible={widgetOptionsModal.visible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.menuModalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.menuHeader}>
              <Text style={[styles.menuTitle, { color: colors.ink }]}>
                {widgetOptionsModal.widget?.title || 'Widget Options'}
              </Text>
              <TouchableOpacity onPress={() => setWidgetOptionsModal({ visible: false, widget: null })}>
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.menuItem, { borderBottomColor: colors.line }]}
              onPress={() => {
                const w = widgetOptionsModal.widget;
                setWidgetOptionsModal({ visible: false, widget: null });
                setEditingWidget(w);
                setWidgetTitleInput(w?.title || '');
                setWidgetColorInput(w?.color || '');
                setWidgetModalVisible(true);
              }}
            >
              <Edit2 size={18} color={colors.ink} style={{ marginRight: 12 }} />
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Rename & Color</Text>
            </TouchableOpacity>

            {pages.length > 1 && (
              <TouchableOpacity
                style={[styles.menuItem, { borderBottomColor: colors.line }]}
                onPress={() => {
                  setWidgetOptionsModal({ visible: false, widget: null });
                  setMoveModalVisible(true);
                }}
              >
                <MoveRight size={18} color={colors.ink} style={{ marginRight: 12 }} />
                <Text style={[styles.menuItemText, { color: colors.ink }]}>Move to Another Page</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => handleDeleteWidget(widgetOptionsModal.widget)}
            >
              <Trash2 size={18} color={colors.danger} style={{ marginRight: 12 }} />
              <Text style={[styles.menuItemText, { color: colors.danger }]}>Delete Widget</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 5: Bulk Add Links Modal */}
      <Modal visible={linkModalVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.modalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>
              Add Links to "{activeWidgetForLinks?.title}"
            </Text>
            <Text style={[styles.modalSub, { color: colors.muted }]}>
              Paste URLs (one per line) or markdown [title](url).
            </Text>

            <TextInput
              style={[
                styles.modalTextArea,
                { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }
              ]}
              placeholder="https://example.com&#10;https://docs.google.com/...&#10;[My Site](https://mysite.com)"
              placeholderTextColor={colors.muted}
              value={bulkLinksText}
              onChangeText={setBulkLinksText}
              multiline
              numberOfLines={5}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
            />

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => {
                  setLinkModalVisible(false);
                  setActiveWidgetForLinks(null);
                }}
              >
                <Text style={[styles.modalBtnCancelText, { color: colors.ink }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleBulkAddSubmit}
              >
                <Text style={[styles.modalBtnConfirmText, { color: colors.accentInk }]}>Add Links</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 6: Edit Single Link Modal */}
      <Modal visible={editLinkModalVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.modalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>Edit Link</Text>

            <Text style={[styles.inputLabel, { color: colors.muted }]}>Title</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="Link title"
              placeholderTextColor={colors.muted}
              value={linkTitleInput}
              onChangeText={setLinkTitleInput}
            />

            <Text style={[styles.inputLabel, { color: colors.muted }]}>URL</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="https://..."
              placeholderTextColor={colors.muted}
              value={linkUrlInput}
              onChangeText={setLinkUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => setEditLinkModalVisible(false)}
              >
                <Text style={[styles.modalBtnCancelText, { color: colors.ink }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleSaveEditLink}
              >
                <Text style={[styles.modalBtnConfirmText, { color: colors.accentInk }]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 7: Move Widget to Another Page */}
      <Modal visible={moveModalVisible} transparent animationType="fade">
        <View style={[styles.modalOverlay, Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && { justifyContent: 'flex-end', paddingBottom: keyboardHeight + 16 }]}>
          <View style={[styles.menuModalBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.menuHeader}>
              <Text style={[styles.menuTitle, { color: colors.ink }]}>Move to Page</Text>
              <TouchableOpacity onPress={() => setMoveModalVisible(false)}>
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            {pages.map((targetPage) => {
              if (targetPage.id === activePage.id) return null;
              return (
                <TouchableOpacity
                  key={targetPage.id}
                  style={[styles.menuItem, { borderBottomColor: colors.line }]}
                  onPress={() => {
                    const w = widgetOptionsModal.widget;
                    if (w) {
                      moveBookmarkWidget(activePage.id, targetPage.id, w.id);
                      showToast(`Moved to ${targetPage.name}`);
                    }
                    setMoveModalVisible(false);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: colors.ink }]}>{targetPage.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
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
    marginRight: 6,
  },
  addWidgetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    marginRight: 8,
  },
  addWidgetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  pagesBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  pagesScrollContent: {
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  pageTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 8,
  },
  pageTabText: {
    fontSize: 13,
  },
  pageOptionsDot: {
    marginLeft: 6,
  },
  newPageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  newPageBtnText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  contentScroll: {
    flex: 1,
  },
  widgetsScrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  searchScrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  searchResultHeader: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  searchResultTextWrap: {
    flex: 1,
    marginHorizontal: 10,
  },
  searchResultTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  searchResultHost: {
    fontSize: 12,
  },
  searchActionBtn: {
    padding: 6,
  },
  webSearchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
  },
  webSearchTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  webSearchSub: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyContainer: {
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
  },
  emptyActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  widgetCard: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  widgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  widgetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  widgetColorDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 8,
  },
  widgetTitle: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
    marginRight: 8,
  },
  widgetBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  widgetBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  widgetHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  widgetIconBtn: {
    padding: 4,
    marginLeft: 6,
  },
  widgetBody: {
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  widgetEmptyLinks: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  widgetEmptyLinksText: {
    fontSize: 12,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  kindBadge: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindBadgeText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  linkInfoWrap: {
    flex: 1,
    marginHorizontal: 10,
  },
  linkTitleText: {
    fontSize: 13.5,
    fontWeight: '600',
    marginBottom: 2,
  },
  linkHostText: {
    fontSize: 11.5,
  },
  linkRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  linkActionBtn: {
    padding: 5,
    marginLeft: 4,
  },
  widgetFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  widgetAddLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  widgetAddLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  widgetBulkAddBtn: {
    paddingVertical: 6,
  },
  widgetBulkAddText: {
    fontSize: 12,
  },
  inlineAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
  },
  inlineAddInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  inlineAddBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  inlineCancelBtn: {
    padding: 4,
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  modalSub: {
    fontSize: 12.5,
    marginBottom: 16,
    lineHeight: 16,
  },
  modalInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 14,
  },
  modalTextArea: {
    height: 100,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 14,
    textAlignVertical: 'top',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  colorPickerLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  colorSwatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    flexWrap: 'wrap',
    gap: 8,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchSelected: {
    borderWidth: 2.5,
    borderColor: '#FFF',
  },
  modalBtnsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalBtnCancel: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  modalBtnCancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalBtnConfirm: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  modalBtnConfirmText: {
    fontSize: 13,
    fontWeight: '700',
  },
  menuModalBox: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
