import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from "sequelize";

export const USER_ROLES = ["customer", "admin"] as const;
const userStatuses = [
  "pending_verification",
  "active",
  "suspended",
  "disabled",
] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof userStatuses)[number];

export function isUserRole(value: unknown): value is UserRole {
  return USER_ROLES.some((role) => role === value);
}

const timestampAttributes = () => ({
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  updatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
});

const bcryptHashPattern = /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const sha256HexPattern = /^[0-9a-f]{64}$/;

function validateOneTimeTokenDates(
  createdAt: Date | null | undefined,
  expiresAt: Date | null | undefined,
  usedAt: Date | null | undefined,
): void {
  if (
    createdAt instanceof Date &&
    expiresAt instanceof Date &&
    expiresAt <= createdAt
  ) {
    throw new Error("Token expiry must follow its creation.");
  }
  if (
    createdAt instanceof Date &&
    usedAt instanceof Date &&
    usedAt < createdAt
  ) {
    throw new Error("Token use cannot predate its creation.");
  }
}

export class User extends Model<
  InferAttributes<User>,
  InferCreationAttributes<User>
> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare passwordHash: string;
  declare role: UserRole;
  declare status: UserStatus;
  declare emailVerifiedAt: CreationOptional<Date | null>;
  declare passwordChangedAt: CreationOptional<Date | null>;
  declare lastLoginAt: CreationOptional<Date | null>;
  declare failedLoginAttempts: CreationOptional<number>;
  declare lockedUntil: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare profile?: NonAttribute<UserProfile | null>;
  declare refreshTokens?: NonAttribute<RefreshToken[]>;
  declare emailVerificationTokens?: NonAttribute<EmailVerificationToken[]>;
  declare passwordResetTokens?: NonAttribute<PasswordResetToken[]>;

  toJSON(): object {
    const { passwordHash: _passwordHash, ...safeUser } = this.get({
      plain: true,
    });
    return safeUser;
  }
}

export class UserProfile extends Model<
  InferAttributes<UserProfile>,
  InferCreationAttributes<UserProfile>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User["id"]>;
  declare fullName: string;
  declare phoneNumber: CreationOptional<string | null>;
  declare avatarUrl: CreationOptional<string | null>;
  declare cloudinaryPublicId: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare user?: NonAttribute<User>;
}

export class RefreshToken extends Model<
  InferAttributes<RefreshToken>,
  InferCreationAttributes<RefreshToken>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User["id"]>;
  declare tokenHash: string;
  declare familyId: string;
  declare expiresAt: Date;
  declare revokedAt: CreationOptional<Date | null>;
  declare replacedByTokenId: CreationOptional<
    ForeignKey<RefreshToken["id"]> | null
  >;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare user?: NonAttribute<User>;
  declare replacedByToken?: NonAttribute<RefreshToken | null>;
  declare replacedTokens?: NonAttribute<RefreshToken[]>;

  toJSON(): object {
    const { tokenHash: _tokenHash, ...safeToken } = this.get({ plain: true });
    return safeToken;
  }
}

export class EmailVerificationToken extends Model<
  InferAttributes<EmailVerificationToken>,
  InferCreationAttributes<EmailVerificationToken>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User["id"]>;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare user?: NonAttribute<User>;

  toJSON(): object {
    const { tokenHash: _tokenHash, ...safeToken } = this.get({ plain: true });
    return safeToken;
  }
}

export class PasswordResetToken extends Model<
  InferAttributes<PasswordResetToken>,
  InferCreationAttributes<PasswordResetToken>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User["id"]>;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare user?: NonAttribute<User>;

  toJSON(): object {
    const { tokenHash: _tokenHash, ...safeToken } = this.get({ plain: true });
    return safeToken;
  }
}

export function initializeUserAuthModels(sequelize: Sequelize): void {
  User.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        validate: { notEmpty: true },
      },
      passwordHash: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: "password_hash",
        validate: { is: bcryptHashPattern },
      },
      role: {
        type: DataTypes.ENUM(...USER_ROLES),
        allowNull: false,
        validate: { isIn: [[...USER_ROLES]] },
      },
      status: {
        type: DataTypes.ENUM(...userStatuses),
        allowNull: false,
        validate: { isIn: [[...userStatuses]] },
      },
      emailVerifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "email_verified_at",
      },
      passwordChangedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "password_changed_at",
      },
      lastLoginAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "last_login_at",
      },
      failedLoginAttempts: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "failed_login_attempts",
        validate: { min: 0, isInt: true },
      },
      lockedUntil: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "locked_until",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "users",
      timestamps: true,
      underscored: true,
      defaultScope: {
        attributes: { exclude: ["passwordHash"] },
      },
      validate: {
        emailIsNonempty(this: User) {
          if (typeof this.email !== "string" || !this.email.trim()) {
            throw new Error("User email cannot be blank.");
          }
        },
      },
    },
  );

  UserProfile.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        field: "user_id",
      },
      fullName: {
        type: DataTypes.STRING(180),
        allowNull: false,
        field: "full_name",
      },
      phoneNumber: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: "phone_number",
      },
      avatarUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "avatar_url",
      },
      cloudinaryPublicId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "cloudinary_public_id",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "user_profiles",
      timestamps: true,
      underscored: true,
      validate: {
        fullNameIsNonempty(this: UserProfile) {
          if (typeof this.fullName !== "string" || !this.fullName.trim()) {
            throw new Error("User profile full name cannot be blank.");
          }
        },
      },
    },
  );

  RefreshToken.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        field: "token_hash",
        validate: { is: sha256HexPattern },
      },
      familyId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "family_id",
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "expires_at",
      },
      revokedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "revoked_at",
      },
      replacedByTokenId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: "replaced_by_token_id",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "refresh_tokens",
      timestamps: true,
      underscored: true,
      defaultScope: {
        attributes: { exclude: ["tokenHash"] },
      },
      validate: {
        tokenDatesAndReplacementAreValid(this: RefreshToken) {
          if (
            this.expiresAt instanceof Date &&
            this.createdAt instanceof Date &&
            this.expiresAt <= this.createdAt
          ) {
            throw new Error("Refresh token expiry must follow its creation.");
          }
          if (
            this.revokedAt instanceof Date &&
            this.createdAt instanceof Date &&
            this.revokedAt < this.createdAt
          ) {
            throw new Error("Refresh token revocation cannot predate creation.");
          }
          if (this.replacedByTokenId === this.id) {
            throw new Error("A refresh token cannot replace itself.");
          }
        },
      },
    },
  );

  EmailVerificationToken.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        field: "token_hash",
        validate: { is: sha256HexPattern },
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "expires_at",
      },
      usedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "used_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "email_verification_tokens",
      timestamps: true,
      underscored: true,
      defaultScope: {
        attributes: { exclude: ["tokenHash"] },
      },
      validate: {
        tokenDatesAreValid(this: EmailVerificationToken) {
          validateOneTimeTokenDates(
            this.createdAt,
            this.expiresAt,
            this.usedAt,
          );
        },
      },
    },
  );

  PasswordResetToken.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        field: "token_hash",
        validate: { is: sha256HexPattern },
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "expires_at",
      },
      usedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "used_at",
      },
      ...timestampAttributes(),
    },
    {
      sequelize,
      tableName: "password_reset_tokens",
      timestamps: true,
      underscored: true,
      defaultScope: {
        attributes: { exclude: ["tokenHash"] },
      },
      validate: {
        tokenDatesAreValid(this: PasswordResetToken) {
          validateOneTimeTokenDates(
            this.createdAt,
            this.expiresAt,
            this.usedAt,
          );
        },
      },
    },
  );

  User.hasOne(UserProfile, {
    foreignKey: "userId",
    as: "profile",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  UserProfile.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });

  User.hasMany(RefreshToken, {
    foreignKey: "userId",
    as: "refreshTokens",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  RefreshToken.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });

  User.hasMany(EmailVerificationToken, {
    foreignKey: "userId",
    as: "emailVerificationTokens",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  EmailVerificationToken.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });

  User.hasMany(PasswordResetToken, {
    foreignKey: "userId",
    as: "passwordResetTokens",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
  PasswordResetToken.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });

  RefreshToken.belongsTo(RefreshToken, {
    foreignKey: "replacedByTokenId",
    as: "replacedByToken",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
  RefreshToken.hasMany(RefreshToken, {
    foreignKey: "replacedByTokenId",
    as: "replacedTokens",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
}
