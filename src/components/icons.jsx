/**
 * Iconos de Fantasya (Phosphor).
 *
 * Mantiene los nombres que usaba la app con lucide-react para que el cambio de
 * librería no obligue a tocar el JSX de cada pantalla. Las props de lucide que
 * Phosphor no entiende se traducen aquí:
 *   - size: lucide usaba 24 px por defecto; se conserva.
 *   - fill="currentColor" (o una clase fill-*): icono relleno (weight="fill").
 *   - strokeWidth >= 2.5: trazo grueso (weight="bold").
 * Para iconos nuevos se puede importar directamente de @phosphor-icons/react.
 */
import { forwardRef } from 'react';
import {
    ArchiveIcon, HashIcon, TargetIcon, ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, ArrowsClockwiseIcon,
    ArrowsDownUpIcon, ArrowsLeftRightIcon, BookOpenIcon, BookmarkSimpleIcon,
    CalendarCheckIcon, CalendarDotsIcon, CalendarIcon, CameraIcon, CaretDoubleLeftIcon,
    CaretDoubleRightIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, CaretUpDownIcon,
    ChartBarHorizontalIcon, ChartBarIcon, ChartPieIcon, ChatCircleDotsIcon,
    ChatCircleIcon, CheckCircleIcon, CheckIcon, CircleNotchIcon, ClockCounterClockwiseIcon,
    ClockIcon, CopyIcon, CouchIcon, CrownIcon, CurrencyEurIcon, DatabaseIcon,
    DiamondIcon, DotsSixVerticalIcon, EnvelopeIcon, EyeIcon, EyeSlashIcon, FireIcon,
    FlagIcon, FloppyDiskIcon, KeyIcon, FunnelIcon, GearIcon, HeartIcon, HouseIcon,
    ImageBrokenIcon, ImageIcon, InfoIcon, LightningIcon, ListBulletsIcon, ListIcon,
    LockIcon, MagnifyingGlassIcon, MedalIcon, MedalMilitaryIcon, MinusCircleIcon,
    MinusIcon, MoonIcon, PaperPlaneRightIcon, PencilSimpleIcon, PlusIcon, PulseIcon,
    PushPinIcon, QuestionIcon, RepeatIcon, RssIcon, ScalesIcon, ShieldCheckIcon,
    ShieldIcon, ShieldPlusIcon, ShieldSlashIcon, ShoppingCartIcon, SignOutIcon, SoccerBallIcon,
    StarIcon, SunIcon, SwordIcon, TagIcon, ThumbsDownIcon, ThumbsUpIcon, TrashIcon,
    TrendDownIcon, TrendUpIcon, TrophyIcon, UploadSimpleIcon, UserCheckIcon,
    UserGearIcon, UserIcon, UserPlusIcon, UsersIcon, WarningCircleIcon, WarningIcon,
    XCircleIcon, XIcon,
} from '@phosphor-icons/react';

const FILL_CLASS = /(^|\s)fill-(?!none\b)/;

function fromPhosphor(PhosphorIcon, name) {
    const Wrapped = forwardRef(function FantasyaIcon(
        // eslint-disable-next-line no-unused-vars -- props de lucide que Phosphor no acepta
        { size = 24, fill, strokeWidth, absoluteStrokeWidth, weight, className, ...rest },
        ref,
    ) {
        const filled = (fill && fill !== 'none') || FILL_CLASS.test(className || '');
        const resolvedWeight = weight
            ?? (filled ? 'fill' : Number(strokeWidth) >= 2.5 ? 'bold' : 'regular');
        return (
            <PhosphorIcon
                ref={ref}
                size={size}
                weight={resolvedWeight}
                className={className}
                aria-hidden={rest['aria-label'] ? undefined : true}
                {...rest}
            />
        );
    });
    Wrapped.displayName = name;
    return Wrapped;
}

export const Archive = fromPhosphor(ArchiveIcon, 'Archive');
export const Activity = fromPhosphor(PulseIcon, 'Activity');
export const AlertCircle = fromPhosphor(WarningCircleIcon, 'AlertCircle');
export const AlertTriangle = fromPhosphor(WarningIcon, 'AlertTriangle');
export const ArrowDown = fromPhosphor(ArrowDownIcon, 'ArrowDown');
export const ArrowLeft = fromPhosphor(ArrowLeftIcon, 'ArrowLeft');
export const ArrowLeftRight = fromPhosphor(ArrowsLeftRightIcon, 'ArrowLeftRight');
export const ArrowRight = fromPhosphor(ArrowRightIcon, 'ArrowRight');
export const ArrowUp = fromPhosphor(ArrowUpIcon, 'ArrowUp');
export const ArrowUpDown = fromPhosphor(ArrowsDownUpIcon, 'ArrowUpDown');
export const Award = fromPhosphor(MedalMilitaryIcon, 'Award');
export const BarChart = fromPhosphor(ChartBarIcon, 'BarChart');
export const BarChart2 = fromPhosphor(ChartBarIcon, 'BarChart2');
export const BarChartHorizontal = fromPhosphor(ChartBarHorizontalIcon, 'BarChartHorizontal');
export const BookOpen = fromPhosphor(BookOpenIcon, 'BookOpen');
export const Bookmark = fromPhosphor(BookmarkSimpleIcon, 'Bookmark');
export const Calendar = fromPhosphor(CalendarIcon, 'Calendar');
export const CalendarCheck = fromPhosphor(CalendarCheckIcon, 'CalendarCheck');
export const CalendarDays = fromPhosphor(CalendarDotsIcon, 'CalendarDays');
export const Camera = fromPhosphor(CameraIcon, 'Camera');
export const Check = fromPhosphor(CheckIcon, 'Check');
export const CheckCircle = fromPhosphor(CheckCircleIcon, 'CheckCircle');
export const CheckCircle2 = fromPhosphor(CheckCircleIcon, 'CheckCircle2');
export const ChevronDown = fromPhosphor(CaretDownIcon, 'ChevronDown');
export const ChevronLeft = fromPhosphor(CaretLeftIcon, 'ChevronLeft');
export const ChevronRight = fromPhosphor(CaretRightIcon, 'ChevronRight');
export const ChevronsLeft = fromPhosphor(CaretDoubleLeftIcon, 'ChevronsLeft');
export const ChevronsRight = fromPhosphor(CaretDoubleRightIcon, 'ChevronsRight');
export const ChevronsUpDown = fromPhosphor(CaretUpDownIcon, 'ChevronsUpDown');
export const Clock = fromPhosphor(ClockIcon, 'Clock');
export const Copy = fromPhosphor(CopyIcon, 'Copy');
export const Crown = fromPhosphor(CrownIcon, 'Crown');
export const Database = fromPhosphor(DatabaseIcon, 'Database');
export const DollarSign = fromPhosphor(CurrencyEurIcon, 'DollarSign');
export const Edit = fromPhosphor(PencilSimpleIcon, 'Edit');
export const Eye = fromPhosphor(EyeIcon, 'Eye');
export const EyeOff = fromPhosphor(EyeSlashIcon, 'EyeOff');
export const Filter = fromPhosphor(FunnelIcon, 'Filter');
export const Flag = fromPhosphor(FlagIcon, 'Flag');
export const Flame = fromPhosphor(FireIcon, 'Flame');
export const Gem = fromPhosphor(DiamondIcon, 'Gem');
export const GripVertical = fromPhosphor(DotsSixVerticalIcon, 'GripVertical');
export const Hash = fromPhosphor(HashIcon, 'Hash');
export const Heart = fromPhosphor(HeartIcon, 'Heart');
export const HelpCircle = fromPhosphor(QuestionIcon, 'HelpCircle');
export const History = fromPhosphor(ClockCounterClockwiseIcon, 'History');
export const Home = fromPhosphor(HouseIcon, 'Home');
export const Image = fromPhosphor(ImageIcon, 'Image');
export const ImageOff = fromPhosphor(ImageBrokenIcon, 'ImageOff');
export const Info = fromPhosphor(InfoIcon, 'Info');
export const KeyRound = fromPhosphor(KeyIcon, 'KeyRound');
export const List = fromPhosphor(ListBulletsIcon, 'List');
export const Loader2 = fromPhosphor(CircleNotchIcon, 'Loader2');
export const LoaderCircle = fromPhosphor(CircleNotchIcon, 'LoaderCircle');
export const Lock = fromPhosphor(LockIcon, 'Lock');
export const LogOut = fromPhosphor(SignOutIcon, 'LogOut');
export const Mail = fromPhosphor(EnvelopeIcon, 'Mail');
export const Medal = fromPhosphor(MedalIcon, 'Medal');
export const Menu = fromPhosphor(ListIcon, 'Menu');
export const MessageCircle = fromPhosphor(ChatCircleIcon, 'MessageCircle');
export const MessageSquare = fromPhosphor(ChatCircleDotsIcon, 'MessageSquare');
export const Minus = fromPhosphor(MinusIcon, 'Minus');
export const MinusCircle = fromPhosphor(MinusCircleIcon, 'MinusCircle');
export const Moon = fromPhosphor(MoonIcon, 'Moon');
export const Pencil = fromPhosphor(PencilSimpleIcon, 'Pencil');
export const PieChart = fromPhosphor(ChartPieIcon, 'PieChart');
export const Pin = fromPhosphor(PushPinIcon, 'Pin');
export const Plus = fromPhosphor(PlusIcon, 'Plus');
export const RefreshCw = fromPhosphor(ArrowsClockwiseIcon, 'RefreshCw');
export const Repeat = fromPhosphor(RepeatIcon, 'Repeat');
export const Rss = fromPhosphor(RssIcon, 'Rss');
export const Save = fromPhosphor(FloppyDiskIcon, 'Save');
export const Scale = fromPhosphor(ScalesIcon, 'Scale');
export const Search = fromPhosphor(MagnifyingGlassIcon, 'Search');
export const Send = fromPhosphor(PaperPlaneRightIcon, 'Send');
export const Settings = fromPhosphor(GearIcon, 'Settings');
export const Shield = fromPhosphor(ShieldIcon, 'Shield');
export const ShieldCheck = fromPhosphor(ShieldCheckIcon, 'ShieldCheck');
export const ShieldOff = fromPhosphor(ShieldSlashIcon, 'ShieldOff');
export const ShieldPlus = fromPhosphor(ShieldPlusIcon, 'ShieldPlus');
export const ShoppingCart = fromPhosphor(ShoppingCartIcon, 'ShoppingCart');
export const SoccerBall = fromPhosphor(SoccerBallIcon, 'SoccerBall');
export const Sofa = fromPhosphor(CouchIcon, 'Sofa');
export const Star = fromPhosphor(StarIcon, 'Star');
export const Sun = fromPhosphor(SunIcon, 'Sun');
export const Swords = fromPhosphor(SwordIcon, 'Swords');
export const Tag = fromPhosphor(TagIcon, 'Tag');
export const Target = fromPhosphor(TargetIcon, 'Target');
export const ThumbsDown = fromPhosphor(ThumbsDownIcon, 'ThumbsDown');
export const ThumbsUp = fromPhosphor(ThumbsUpIcon, 'ThumbsUp');
export const Trash2 = fromPhosphor(TrashIcon, 'Trash2');
export const TrendingDown = fromPhosphor(TrendDownIcon, 'TrendingDown');
export const TrendingUp = fromPhosphor(TrendUpIcon, 'TrendingUp');
export const Trophy = fromPhosphor(TrophyIcon, 'Trophy');
export const Upload = fromPhosphor(UploadSimpleIcon, 'Upload');
export const User = fromPhosphor(UserIcon, 'User');
export const UserCheck = fromPhosphor(UserCheckIcon, 'UserCheck');
export const UserCog = fromPhosphor(UserGearIcon, 'UserCog');
export const UserPlus = fromPhosphor(UserPlusIcon, 'UserPlus');
export const Users = fromPhosphor(UsersIcon, 'Users');
export const X = fromPhosphor(XIcon, 'X');
export const XCircle = fromPhosphor(XCircleIcon, 'XCircle');
export const Zap = fromPhosphor(LightningIcon, 'Zap');
